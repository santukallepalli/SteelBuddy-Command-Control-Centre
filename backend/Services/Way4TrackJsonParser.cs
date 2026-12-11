using System.Globalization;
using System.Text.Json;
using BuddyCommand.Api.DTOs.Operations;

namespace BuddyCommand.Api.Services;

public record Way4TrackTokenParseResult(
    bool Success,
    string? Token,
    string? Message);

public record Way4TrackLiveParseResult(
    bool Success,
    bool IsAuthError,
    string? ErrorMessage,
    IReadOnlyList<Way4TrackVehicleDto> Vehicles);

public static class Way4TrackJsonParser
{
    private static readonly TimeSpan IstOffset = TimeSpan.FromMinutes(330);
    private static readonly string[] IstTimestampFormats =
    [
        "dd-MM-yyyy HH:mm:ss",
        "d-M-yyyy H:mm:ss",
        "dd-MM-yyyy H:mm:ss",
        "yyyy-MM-dd HH:mm:ss"
    ];

    public static Way4TrackTokenParseResult ParseTokenResponse(string json)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            return new Way4TrackTokenParseResult(false, null, "Way4Track returned an empty authentication response.");
        }

        try
        {
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object)
            {
                return new Way4TrackTokenParseResult(false, null, "Unexpected Way4Track token response format.");
            }

            var resultCode = GetOptionalInt(root, "result");
            var message = GetOptionalString(root, "message");
            string? token = null;

            if (TryGetPropertyIgnoreCase(root, "data", out var dataElement) &&
                dataElement.ValueKind == JsonValueKind.Object)
            {
                token = GetOptionalString(dataElement, "token");
            }

            if (resultCode == 1 && !string.IsNullOrWhiteSpace(token))
            {
                return new Way4TrackTokenParseResult(true, token, message);
            }

            return new Way4TrackTokenParseResult(
                false,
                null,
                message ?? "Way4Track authentication rejected the configured credentials.");
        }
        catch (JsonException)
        {
            return new Way4TrackTokenParseResult(false, null, "Way4Track authentication response was not valid JSON.");
        }
    }

    public static Way4TrackLiveParseResult ParseLiveDataResponse(
        string json,
        DateTimeOffset evaluatedAtUtc,
        int staleThresholdMinutes)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            return new Way4TrackLiveParseResult(false, false, "Way4Track returned an empty live telemetry response.", []);
        }

        try
        {
            using var doc = JsonDocument.Parse(json);
            var payload = doc.RootElement;
            if (payload.ValueKind != JsonValueKind.Object)
            {
                return new Way4TrackLiveParseResult(false, false, "Unexpected Way4Track live response structure.", []);
            }

            // Explicit result error wrapper (e.g. {"result":0,"message":"Invalid Token"})
            var resultCode = GetOptionalInt(payload, "result");
            var topMessage = GetOptionalString(payload, "message") ?? ExtractErrorMessage(payload);
            if (resultCode is 0 || (resultCode.HasValue && resultCode != 1 && !TryGetPropertyIgnoreCase(payload, "root", out _)))
            {
                var authError = IsTokenFailureMessage(topMessage) || (resultCode == 0 && string.IsNullOrWhiteSpace(topMessage));
                return new Way4TrackLiveParseResult(
                    false,
                    authError,
                    topMessage ?? "Way4Track live telemetry request was rejected.",
                    []);
            }

            if (!TryGetPropertyIgnoreCase(payload, "root", out var rootElement) ||
                rootElement.ValueKind != JsonValueKind.Object)
            {
                var errMsg = topMessage ?? "Way4Track live telemetry response did not contain root vehicle data.";
                return new Way4TrackLiveParseResult(
                    false,
                    IsTokenFailureMessage(errMsg),
                    errMsg,
                    []);
            }

            if (!TryGetPropertyIgnoreCase(rootElement, "VehicleData", out var vehicleDataElement))
            {
                var rootErr = ExtractErrorMessage(rootElement)
                    ?? topMessage
                    ?? "Way4Track live telemetry response did not contain VehicleData.";
                return new Way4TrackLiveParseResult(
                    false,
                    IsTokenFailureMessage(rootErr),
                    rootErr,
                    []);
            }

            if (vehicleDataElement.ValueKind == JsonValueKind.String)
            {
                var textMsg = vehicleDataElement.GetString()?.Trim();
                var errMsg = !string.IsNullOrWhiteSpace(textMsg) && !IsSentinelMissing(textMsg)
                    ? textMsg
                    : (ExtractErrorMessage(rootElement) ?? topMessage ?? "Way4Track returned a status message instead of VehicleData.");
                return new Way4TrackLiveParseResult(
                    false,
                    IsTokenFailureMessage(errMsg),
                    errMsg,
                    []);
            }

            if (vehicleDataElement.ValueKind is not (JsonValueKind.Array or JsonValueKind.Object))
            {
                var rootErr = ExtractErrorMessage(rootElement)
                    ?? topMessage
                    ?? "Way4Track VehicleData payload was not an array or object.";
                return new Way4TrackLiveParseResult(
                    false,
                    IsTokenFailureMessage(rootErr),
                    rootErr,
                    []);
            }

            var vehicles = new List<Way4TrackVehicleDto>();
            if (vehicleDataElement.ValueKind == JsonValueKind.Array)
            {
                foreach (var item in vehicleDataElement.EnumerateArray())
                {
                    if (item.ValueKind == JsonValueKind.Object)
                    {
                        vehicles.Add(ParseVehicleElement(item, evaluatedAtUtc, staleThresholdMinutes));
                    }
                }
            }
            else if (vehicleDataElement.ValueKind == JsonValueKind.Object)
            {
                vehicles.Add(ParseVehicleElement(vehicleDataElement, evaluatedAtUtc, staleThresholdMinutes));
            }

            return new Way4TrackLiveParseResult(true, false, null, vehicles);
        }
        catch (JsonException)
        {
            return new Way4TrackLiveParseResult(false, false, "Way4Track live telemetry response was not valid JSON.", []);
        }
    }

    public static Way4TrackVehicleDto ParseVehicleElement(
        JsonElement item,
        DateTimeOffset evaluatedAtUtc,
        int staleThresholdMinutes)
    {
        var imei = GetOptionalString(item, "Imeino") ?? string.Empty;
        var vehicleNoRaw = GetOptionalString(item, "Vehicle_No");
        var vehicleName = GetOptionalString(item, "Vehicle_Name");
        var vehicleNo = (vehicleNoRaw ?? vehicleName ?? imei).Trim().ToUpperInvariant();

        var lat = GetOptionalDecimal(item, "Latitude");
        var lng = GetOptionalDecimal(item, "Longitude");
        if (lat is < -90m or > 90m || lng is < -180m or > 180m)
        {
            lat = null;
            lng = null;
        }

        var rawStatus = GetOptionalString(item, "Status");
        var ignitionState = GetOptionalString(item, "IGN");
        var powerState = GetOptionalString(item, "Power");
        var gpsState = GetOptionalString(item, "GPS");
        var speedKmh = GetOptionalDouble(item, "Speed");

        var ignitionOn = ParseOnOff(ignitionState);
        var powerOn = ParseOnOff(powerState);
        var gpsFixOn = ParseOnOff(gpsState);

        var gpsActualTimeUtc = ParseIstTimestamp(GetOptionalString(item, "GPSActualTime"));
        var deviceDatetimeUtc = ParseIstTimestamp(GetOptionalString(item, "Datetime"));
        var freshnessTimestamp = gpsActualTimeUtc ?? deviceDatetimeUtc;
        var (signalAgeMinutes, isStale) = UserAccessHelper.EvaluateFreshness(
            freshnessTimestamp,
            evaluatedAtUtc,
            staleThresholdMinutes,
            treatMissingAsStale: true);

        var fuelSensors = ParseFuelSensors(item);
        var primaryFuel = fuelSensors
            .Where(f => f.Value.HasValue && f.PortName.Contains("fuel", StringComparison.OrdinalIgnoreCase))
            .Select(f => f.Value)
            .FirstOrDefault()
            ?? fuelSensors.Where(f => f.Value.HasValue).Select(f => f.Value).FirstOrDefault();

        var driverParts = new[]
        {
            GetOptionalString(item, "Driver_First_Name"),
            GetOptionalString(item, "Driver_Middle_Name"),
            GetOptionalString(item, "Driver_Last_Name")
        }.Where(p => !string.IsNullOrWhiteSpace(p));
        var driverName = string.Join(" ", driverParts);
        if (string.IsNullOrWhiteSpace(driverName))
        {
            driverName = null;
        }

        return new Way4TrackVehicleDto(
            VehicleNo: vehicleNo,
            VehicleName: vehicleName,
            VehicleType: GetOptionalString(item, "Vehicletype"),
            DeviceModel: GetOptionalString(item, "DeviceModel"),
            Imei: imei,
            Company: GetOptionalString(item, "Company"),
            Branch: GetOptionalString(item, "Branch"),
            Latitude: lat,
            Longitude: lng,
            SpeedKmh: speedKmh,
            HeadingDegrees: GetOptionalDouble(item, "Angle"),
            AltitudeMeters: GetOptionalDouble(item, "Altitude"),
            RawStatus: rawStatus,
            NormalizedStatus: NormalizeStatus(rawStatus, powerOn, speedKmh, ignitionOn),
            IgnitionOn: ignitionOn,
            IgnitionState: ignitionState,
            PowerOn: powerOn,
            PowerState: powerState,
            GpsFixOn: gpsFixOn,
            GpsState: gpsState,
            SatelliteCount: GetOptionalInt(item, "satellite_count"),
            GpsHdop: GetOptionalString(item, "gps_hdop"),
            Course: GetOptionalString(item, "course"),
            Heartbeat: GetOptionalString(item, "heartbeat"),
            OdometerKm: GetOptionalDouble(item, "Odometer"),
            CanOdometerMeters: GetOptionalDouble(item, "can_odometer"),
            ExternalVoltage: GetOptionalDouble(item, "ExternalVolt"),
            BatteryPercentage: GetOptionalDouble(item, "battery_percentage"),
            FuelLevel: primaryFuel,
            FuelSensors: fuelSensors,
            Location: GetOptionalString(item, "Location"),
            Poi: GetOptionalString(item, "POI"),
            AcState: GetOptionalString(item, "AC"),
            Temperature: GetOptionalString(item, "Temperature"),
            Humidity: GetOptionalString(item, "Humidity"),
            DriverName: driverName,
            ImmobilizeState: GetOptionalString(item, "Immobilize_State"),
            SosState: GetOptionalString(item, "SOS"),
            Elock: GetOptionalString(item, "elock"),
            Vin: GetOptionalString(item, "Vin"),
            IbuttonRfid: GetOptionalString(item, "Ibutton/RFID"),
            GpsActualTimeUtc: gpsActualTimeUtc,
            DeviceDatetimeUtc: deviceDatetimeUtc,
            SignalAgeMinutes: signalAgeMinutes,
            IsStale: isStale);
    }

    public static DateTimeOffset? ParseIstTimestamp(string? raw)
    {
        if (IsSentinelMissing(raw))
        {
            return null;
        }

        var trimmed = raw!.Trim();
        if (DateTime.TryParseExact(
                trimmed,
                IstTimestampFormats,
                CultureInfo.InvariantCulture,
                DateTimeStyles.None,
                out var localIst))
        {
            return new DateTimeOffset(DateTime.SpecifyKind(localIst, DateTimeKind.Unspecified), IstOffset)
                .ToUniversalTime();
        }

        if (DateTimeOffset.TryParse(
                trimmed,
                CultureInfo.InvariantCulture,
                DateTimeStyles.AssumeUniversal,
                out var parsedOffset))
        {
            return parsedOffset.ToUniversalTime();
        }

        return null;
    }

    public static string NormalizeStatus(
        string? rawStatus,
        bool? powerOn,
        double? speedKmh = null,
        bool? ignitionOn = null)
    {
        var normalized = rawStatus?.Trim().ToUpperInvariant();

        if (normalized is "OFFLINE" or "NO DATA" or "NODATA" or "DISCONNECTED" or "INACTIVE")
        {
            return "OFFLINE";
        }

        if (speedKmh is > 0d || normalized is "RUNNING" or "MOVING" or "MOVE")
        {
            return "MOVING";
        }

        if (normalized is "IDLE" or "IDLING" || ignitionOn == true)
        {
            return "IDLE";
        }

        if (normalized is "STOP" or "STOPPED" or "PARKED" or "PARKING" or "HALT" || ignitionOn == false)
        {
            return "STOP";
        }

        return powerOn == false ? "OFFLINE" : "UNKNOWN";
    }

    private static IReadOnlyList<Way4TrackFuelSensorDto> ParseFuelSensors(JsonElement item)
    {
        if (!TryGetPropertyIgnoreCase(item, "Fuel", out var fuelEl) ||
            fuelEl.ValueKind != JsonValueKind.Array)
        {
            return [];
        }

        var sensors = new List<Way4TrackFuelSensorDto>();
        foreach (var entry in fuelEl.EnumerateArray())
        {
            if (entry.ValueKind != JsonValueKind.Object)
            {
                continue;
            }

            var portName = GetOptionalString(entry, "port_name") ?? "Fuel";
            var val = GetOptionalDouble(entry, "value");
            sensors.Add(new Way4TrackFuelSensorDto(portName, val));
        }

        return sensors;
    }

    private static bool? ParseOnOff(string? raw)
    {
        if (IsSentinelMissing(raw))
        {
            return null;
        }

        return raw!.Trim().ToUpperInvariant() switch
        {
            "ON" or "1" or "TRUE" or "YES" => true,
            "OFF" or "0" or "FALSE" or "NO" => false,
            _ => null
        };
    }

    private static string? ExtractErrorMessage(JsonElement obj)
    {
        if (obj.ValueKind != JsonValueKind.Object)
        {
            return null;
        }

        string[] errorKeys = ["error", "message", "status", "description", "msg", "reason"];
        foreach (var key in errorKeys)
        {
            var value = GetOptionalString(obj, key);
            if (!string.IsNullOrWhiteSpace(value))
            {
                return value;
            }
        }

        return null;
    }

    private static bool IsTokenFailureMessage(string? message)
    {
        if (string.IsNullOrWhiteSpace(message))
        {
            return false;
        }

        return message.Contains("token", StringComparison.OrdinalIgnoreCase) ||
               message.Contains("auth", StringComparison.OrdinalIgnoreCase) ||
               message.Contains("expired", StringComparison.OrdinalIgnoreCase) ||
               message.Contains("unauthorized", StringComparison.OrdinalIgnoreCase);
    }

    private static bool TryGetPropertyIgnoreCase(JsonElement obj, string name, out JsonElement value)
    {
        if (obj.TryGetProperty(name, out value))
        {
            return true;
        }

        foreach (var prop in obj.EnumerateObject())
        {
            if (string.Equals(prop.Name, name, StringComparison.OrdinalIgnoreCase))
            {
                value = prop.Value;
                return true;
            }
        }

        value = default;
        return false;
    }

    private static string? GetOptionalString(JsonElement obj, string propName)
    {
        if (!TryGetPropertyIgnoreCase(obj, propName, out var el))
        {
            return null;
        }

        string? text = el.ValueKind switch
        {
            JsonValueKind.String => el.GetString(),
            JsonValueKind.Number => el.GetRawText(),
            JsonValueKind.True => "true",
            JsonValueKind.False => "false",
            _ => null
        };

        return IsSentinelMissing(text) ? null : text!.Trim();
    }

    private static decimal? GetOptionalDecimal(JsonElement obj, string propName)
    {
        if (!TryGetPropertyIgnoreCase(obj, propName, out var el))
        {
            return null;
        }

        if (el.ValueKind == JsonValueKind.Number && el.TryGetDecimal(out var numeric))
        {
            return numeric;
        }

        if (el.ValueKind == JsonValueKind.String)
        {
            var raw = el.GetString();
            if (!IsSentinelMissing(raw) &&
                decimal.TryParse(raw!.Trim(), NumberStyles.Any, CultureInfo.InvariantCulture, out var parsed))
            {
                return parsed;
            }
        }

        return null;
    }

    private static double? GetOptionalDouble(JsonElement obj, string propName)
    {
        if (!TryGetPropertyIgnoreCase(obj, propName, out var el))
        {
            return null;
        }

        if (el.ValueKind == JsonValueKind.Number && el.TryGetDouble(out var numeric))
        {
            return double.IsFinite(numeric) ? numeric : null;
        }

        if (el.ValueKind == JsonValueKind.String)
        {
            var raw = el.GetString();
            if (!IsSentinelMissing(raw) &&
                double.TryParse(raw!.Trim(), NumberStyles.Any, CultureInfo.InvariantCulture, out var parsed) &&
                double.IsFinite(parsed))
            {
                return parsed;
            }
        }

        return null;
    }

    private static int? GetOptionalInt(JsonElement obj, string propName)
    {
        if (!TryGetPropertyIgnoreCase(obj, propName, out var el))
        {
            return null;
        }

        if (el.ValueKind == JsonValueKind.Number && el.TryGetInt32(out var numeric))
        {
            return numeric;
        }

        if (el.ValueKind == JsonValueKind.String)
        {
            var raw = el.GetString();
            if (!IsSentinelMissing(raw) &&
                int.TryParse(raw!.Trim(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsed))
            {
                return parsed;
            }
        }

        return null;
    }

    private static bool IsSentinelMissing(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return true;
        }

        var trimmed = value.Trim();
        return trimmed == "--" ||
               string.Equals(trimmed, "NA", StringComparison.OrdinalIgnoreCase) ||
               string.Equals(trimmed, "N/A", StringComparison.OrdinalIgnoreCase) ||
               string.Equals(trimmed, "null", StringComparison.OrdinalIgnoreCase);
    }
}

using System.Net;
using System.Text;
using System.Text.Json;
using BuddyCommand.Api.Options;
using BuddyCommand.Api.Services;
using Microsoft.Extensions.Logging.Abstractions;
using OptionsFactory = Microsoft.Extensions.Options.Options;
using Xunit;

namespace BuddyCommand.Api.Tests;

public class Way4TrackIntegrationTests
{
    private const string SampleLiveResponseJson = """
        {
          "root": {
            "VehicleData": [
              {
                "Company": "STEEL BUDDY",
                "heartbeat": "no",
                "Latitude": "17.9689983",
                "GPS": "ON",
                "mcc": "404",
                "lac": "",
                "Status": "IDLE",
                "DeviceModel": "HCV5 Lite",
                "AC": "--",
                "gps_hdop": "NA",
                "Odometer": "51357",
                "POI": "--",
                "Longitude": "83.1578316",
                "satellite_count": 21,
                "Ibutton/RFID": "",
                "BLE": [],
                "ExternalVolt": "14.49",
                "Driver_Last_Name": "--",
                "Vehicle_Name": "AP39VC9015",
                "Temperature": "--",
                "cellid": "NA",
                "Vehicle_No": "AP39VC9015",
                "Door1": "--",
                "elock": "--",
                "Door4": "--",
                "Branch": "STEEL BUDDY",
                "Vehicletype": "Bowser Truck",
                "Door2": "--",
                "Humidity": "",
                "Door3": "--",
                "course": "",
                "GPSActualTime": "11-12-2026 10:15:36",
                "Datetime": "11-12-2026 10:15:39",
                "Speed": "0",
                "mnc": "49",
                "can_odometer": "41036000",
                "Imeino": "863514054196734",
                "Driver_Middle_Name": "--",
                "Immobilize_State": "--",
                "IGN": "ON",
                "Driver_First_Name": "--",
                "Angle": "292",
                "SOS": "--",
                "Fuel": [{ "port_name": "CAN fuel level1", "value": 16.8 }],
                "Vin": "--",
                "battery_percentage": "0",
                "Power": "ON",
                "username": "sample-operator@example.com",
                "Location": "Sivalayam, Relligavirammapeta, Andhra Pradesh (SE)",
                "Altitude": "78"
              }
            ]
          }
        }
        """;

    [Fact]
    public void ParseLiveDataResponse_ParsesExactSampleVehiclePayload_AP39VC9015()
    {
        var evaluatedAtUtc = new DateTimeOffset(2026, 12, 11, 4, 50, 0, TimeSpan.Zero);

        var parsed = Way4TrackJsonParser.ParseLiveDataResponse(
            SampleLiveResponseJson,
            evaluatedAtUtc,
            staleThresholdMinutes: 15);

        Assert.True(parsed.Success);
        Assert.False(parsed.IsAuthError);
        var vehicle = Assert.Single(parsed.Vehicles);

        Assert.Equal("AP39VC9015", vehicle.VehicleNo);
        Assert.Equal("Bowser Truck", vehicle.VehicleType);
        Assert.Equal("HCV5 Lite", vehicle.DeviceModel);
        Assert.Equal("863514054196734", vehicle.Imei);
        Assert.Equal(17.9689983m, vehicle.Latitude);
        Assert.Equal(83.1578316m, vehicle.Longitude);
        Assert.Equal(0d, vehicle.SpeedKmh);
        Assert.Equal(292d, vehicle.HeadingDegrees);
        Assert.Equal(78d, vehicle.AltitudeMeters);
        Assert.Equal("IDLE", vehicle.RawStatus);
        Assert.Equal("IDLE", vehicle.NormalizedStatus);
        Assert.True(vehicle.IgnitionOn);
        Assert.True(vehicle.PowerOn);
        Assert.True(vehicle.GpsFixOn);
        Assert.Equal(21, vehicle.SatelliteCount);
        Assert.Equal(51357d, vehicle.OdometerKm);
        Assert.Equal(41036000d, vehicle.CanOdometerMeters);
        Assert.Equal(14.49d, vehicle.ExternalVoltage);
        Assert.Equal(0d, vehicle.BatteryPercentage);
        Assert.Equal(16.8d, vehicle.FuelLevel);
        Assert.Single(vehicle.FuelSensors);
        Assert.Equal("CAN fuel level1", vehicle.FuelSensors[0].PortName);
        Assert.Equal("Sivalayam, Relligavirammapeta, Andhra Pradesh (SE)", vehicle.Location);

        // "--", "", and "NA" should normalize to null
        Assert.Null(vehicle.AcState);
        Assert.Null(vehicle.GpsHdop);
        Assert.Null(vehicle.Poi);
        Assert.Null(vehicle.Temperature);
        Assert.Null(vehicle.DriverName);
        Assert.Null(vehicle.ImmobilizeState);
        Assert.Null(vehicle.SosState);
        Assert.Null(vehicle.Vin);
        Assert.Null(vehicle.IbuttonRfid);

        // 11-12-2026 10:15:36 IST (UTC+05:30) == 2026-12-11T04:45:36Z
        Assert.Equal(new DateTimeOffset(2026, 12, 11, 4, 45, 36, TimeSpan.Zero), vehicle.GpsActualTimeUtc);
        Assert.Equal(new DateTimeOffset(2026, 12, 11, 4, 45, 39, TimeSpan.Zero), vehicle.DeviceDatetimeUtc);
        Assert.False(vehicle.IsStale);
    }

    [Fact]
    public void ParseLiveDataResponse_ToleratesNumericValuesAndInvalidCoordinates()
    {
        const string json = """
            {
              "root": {
                "VehicleData": [
                  {
                    "Vehicle_No": "AP39XX0001",
                    "Imeino": "111222333444555",
                    "Latitude": 17.701,
                    "Longitude": 83.202,
                    "Speed": 42.5,
                    "Angle": 180,
                    "Odometer": 1000,
                    "ExternalVolt": 24.1,
                    "Status": "RUNNING",
                    "GPSActualTime": "not-a-date",
                    "Fuel": [{ "port_name": "Tank 1", "value": "55.2" }]
                  }
                ]
              }
            }
            """;

        var parsed = Way4TrackJsonParser.ParseLiveDataResponse(
            json,
            new DateTimeOffset(2026, 12, 11, 5, 0, 0, TimeSpan.Zero),
            15);

        Assert.True(parsed.Success);
        var v = Assert.Single(parsed.Vehicles);
        Assert.Equal("MOVING", v.NormalizedStatus);
        Assert.Equal(17.701m, v.Latitude);
        Assert.Equal(83.202m, v.Longitude);
        Assert.Equal(42.5d, v.SpeedKmh);
        Assert.Equal(55.2d, v.FuelLevel);
        Assert.Null(v.GpsActualTimeUtc);
        Assert.True(v.IsStale);
    }

    [Theory]
    [InlineData(HttpStatusCode.Unauthorized, "{}")]
    [InlineData(HttpStatusCode.OK, """{"result":0,"message":"Invalid token"}""")]
    public async Task FetchLiveVehiclesAsync_RefreshesTokenAndRetriesOnceOnAuthFailure(
        HttpStatusCode firstLiveStatusCode,
        string firstLiveBody)
    {
        var tokenCalls = 0;
        var liveCalls = 0;
        string? secondLiveBodyCaptured = null;
        long? tokenContentLength = null;
        long? liveContentLength = null;

        var handler = new StubHttpMessageHandler(async request =>
        {
            Assert.NotNull(request.Content);
            Assert.IsType<StringContent>(request.Content);
            Assert.Equal("application/json", request.Content.Headers.ContentType?.MediaType);
            Assert.True(request.Content.Headers.ContentLength > 0);
            Assert.NotEqual(true, request.Headers.TransferEncodingChunked);

            var url = request.RequestUri!.ToString();
            if (url.Contains("token=generateAccessToken", StringComparison.Ordinal))
            {
                tokenCalls++;
                tokenContentLength = request.Content.Headers.ContentLength;
                var issuedToken = tokenCalls == 1 ? "stale-token" : "fresh-token";
                var tokenJson = JsonSerializer.Serialize(new
                {
                    result = 1,
                    data = new { token = issuedToken },
                    message = ""
                });
                return new HttpResponseMessage(HttpStatusCode.OK)
                {
                    Content = new StringContent(tokenJson, Encoding.UTF8, "application/json")
                };
            }

            liveCalls++;
            liveContentLength = request.Content.Headers.ContentLength;
            var authHeader = request.Headers.TryGetValues("auth-code", out var values)
                ? values.FirstOrDefault()
                : null;

            if (liveCalls == 1)
            {
                Assert.Equal("stale-token", authHeader);
                return new HttpResponseMessage(firstLiveStatusCode)
                {
                    Content = new StringContent(firstLiveBody, Encoding.UTF8, "application/json")
                };
            }

            Assert.Equal("fresh-token", authHeader);
            secondLiveBodyCaptured = await request.Content.ReadAsStringAsync();
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(SampleLiveResponseJson, Encoding.UTF8, "application/json")
            };
        });

        var options = OptionsFactory.Create(new Way4TrackOptions
        {
            Enabled = true,
            BaseUrl = "http://15.207.135.30",
            Username = "demo@example.com",
            Password = "demo-password",
            ProjectId = 37
        });
        var opsOptions = OptionsFactory.Create(new OperationsOptions { StaleSourceThresholdMinutes = 15 });
        using var tokenProvider = new Way4TrackTokenProvider(options);
        using var httpClient = new HttpClient(handler);
        var client = new Way4TrackClient(
            httpClient,
            tokenProvider,
            options,
            opsOptions,
            NullLogger<Way4TrackClient>.Instance);

        var firstResult = await client.FetchLiveVehiclesAsync();
        Assert.True(firstResult.Success);
        Assert.Single(firstResult.Vehicles);
        Assert.Equal("AP39VC9015", firstResult.Vehicles[0].VehicleNo);
        Assert.Equal(2, tokenCalls);
        Assert.Equal(2, liveCalls);
        Assert.True(tokenContentLength > 0);
        Assert.True(liveContentLength > 0);
        Assert.NotNull(secondLiveBodyCaptured);
        Assert.Contains("\"Company_names\"", secondLiveBodyCaptured);
        Assert.Contains("\"vehicle nos\"", secondLiveBodyCaptured);
        Assert.Contains("\"imei nos\"", secondLiveBodyCaptured);
        Assert.Contains("\"format\":\"json\"", secondLiveBodyCaptured);

        // Subsequent poll must reuse cached fresh-token without hitting generateAccessToken again
        var secondResult = await client.FetchLiveVehiclesAsync();
        Assert.True(secondResult.Success);
        Assert.Equal(2, tokenCalls);
        Assert.Equal(3, liveCalls);
    }

    [Fact]
    public async Task FetchLiveVehiclesAsync_WhenUnconfigured_DoesNotCallUpstreamHttp()
    {
        var calls = 0;
        var handler = new StubHttpMessageHandler(_ =>
        {
            calls++;
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK));
        });

        var options = OptionsFactory.Create(new Way4TrackOptions
        {
            Enabled = true,
            BaseUrl = "http://15.207.135.30",
            Username = "",
            Password = ""
        });
        var opsOptions = OptionsFactory.Create(new OperationsOptions());
        using var tokenProvider = new Way4TrackTokenProvider(options);
        using var httpClient = new HttpClient(handler);
        var client = new Way4TrackClient(
            httpClient,
            tokenProvider,
            options,
            opsOptions,
            NullLogger<Way4TrackClient>.Instance);

        var result = await client.FetchLiveVehiclesAsync();

        Assert.False(result.Success);
        Assert.False(result.IsConfigured);
        Assert.Equal(0, calls);
    }

    [Fact]
    public void LiveStore_InitializesProviderStatusAndRetainsLastKnownVehiclesWhenDegraded()
    {
        var unconfiguredStore = new Way4TrackLiveStore(OptionsFactory.Create(new Way4TrackOptions
        {
            Enabled = true,
            Username = "",
            Password = ""
        }));
        var initialUnconfigured = unconfiguredStore.GetSnapshot(DateTimeOffset.UtcNow, 15, 20);
        Assert.Equal("unconfigured", initialUnconfigured.ProviderStatus);

        var configuredStore = new Way4TrackLiveStore(OptionsFactory.Create(new Way4TrackOptions
        {
            Enabled = true,
            Username = "demo@example.com",
            Password = "secret"
        }));
        var initialConfigured = configuredStore.GetSnapshot(DateTimeOffset.UtcNow, 15, 20);
        Assert.Equal("ok", initialConfigured.ProviderStatus);

        var syncedAt = new DateTimeOffset(2026, 12, 11, 4, 50, 0, TimeSpan.Zero);
        var parsed = Way4TrackJsonParser.ParseLiveDataResponse(SampleLiveResponseJson, syncedAt, 15);
        configuredStore.RecordSuccess(parsed.Vehicles, syncedAt);
        configuredStore.RecordFailure("Upstream timeout", syncedAt.AddMinutes(1));

        var degraded = configuredStore.GetSnapshot(syncedAt.AddMinutes(1), 15, 20);
        Assert.Equal("degraded", degraded.ProviderStatus);
        var retained = Assert.Single(degraded.Vehicles);
        Assert.Equal("AP39VC9015", retained.VehicleNo);
    }

    [Fact]
    public void ParseLiveDataResponse_ReturnsErrorAndNonAuth_WhenRootMissingVehicleData()
    {
        var evaluatedAt = new DateTimeOffset(2026, 12, 11, 5, 0, 0, TimeSpan.Zero);
        const string throttledJson = """{"root":{"error":"Try after 60 seconds"}}""";

        var parsed = Way4TrackJsonParser.ParseLiveDataResponse(throttledJson, evaluatedAt, 15);

        Assert.False(parsed.Success);
        Assert.False(parsed.IsAuthError);
        Assert.Equal("Try after 60 seconds", parsed.ErrorMessage);
        Assert.Empty(parsed.Vehicles);
    }

    [Fact]
    public void ParseLiveDataResponse_ReturnsErrorAndNonAuth_WhenVehicleDataIsString()
    {
        var evaluatedAt = new DateTimeOffset(2026, 12, 11, 5, 0, 0, TimeSpan.Zero);
        const string throttledJson = """{"root":{"VehicleData":"Rate limit exceeded"}}""";

        var parsed = Way4TrackJsonParser.ParseLiveDataResponse(throttledJson, evaluatedAt, 15);

        Assert.False(parsed.Success);
        Assert.False(parsed.IsAuthError);
        Assert.Equal("Rate limit exceeded", parsed.ErrorMessage);
        Assert.Empty(parsed.Vehicles);
    }

    [Fact]
    public void LiveStore_RetainsCachedVehicles_WhenRecordSuccessReceivesEmptyList()
    {
        var store = new Way4TrackLiveStore(OptionsFactory.Create(new Way4TrackOptions
        {
            Enabled = true,
            Username = "demo@example.com",
            Password = "secret"
        }));

        var firstSync = new DateTimeOffset(2026, 12, 11, 4, 50, 0, TimeSpan.Zero);
        var parsed = Way4TrackJsonParser.ParseLiveDataResponse(SampleLiveResponseJson, firstSync, 15);
        store.RecordSuccess(parsed.Vehicles, firstSync);

        var secondSync = firstSync.AddSeconds(25);
        store.RecordSuccess([], secondSync);

        var snapshot = store.GetSnapshot(secondSync, 15, 65);
        Assert.Equal("ok", snapshot.ProviderStatus);
        Assert.Equal(secondSync, snapshot.LastSyncedAtUtc);
        var retained = Assert.Single(snapshot.Vehicles);
        Assert.Equal("AP39VC9015", retained.VehicleNo);
    }

    [Fact]
    public async Task SyncService_RespectsCooldown_WhenCalledWithinCooldownWithCachedVehicles()
    {
        var way4TrackOptions = OptionsFactory.Create(new Way4TrackOptions
        {
            Enabled = true,
            Username = "demo@example.com",
            Password = "secret",
            PollIntervalSeconds = 65,
            MinFetchCooldownSeconds = 55
        });
        var operationsOptions = OptionsFactory.Create(new OperationsOptions
        {
            StaleSourceThresholdMinutes = 15
        });

        var timeProvider = new MutableTimeProvider(new DateTimeOffset(2026, 12, 11, 4, 50, 0, TimeSpan.Zero));
        var store = new Way4TrackLiveStore(way4TrackOptions);
        var fetchCalls = 0;
        var stubClient = new StubWay4TrackClient(() =>
        {
            fetchCalls++;
            var now = timeProvider.GetUtcNow();
            var parsed = Way4TrackJsonParser.ParseLiveDataResponse(SampleLiveResponseJson, now, 15);
            return new Way4TrackFetchResult(
                Success: true,
                IsConfigured: true,
                ErrorMessage: null,
                Vehicles: parsed.Vehicles);
        });

        using var syncService = new Way4TrackSyncService(
            new StubServiceScopeFactory(),
            stubClient,
            store,
            way4TrackOptions,
            operationsOptions,
            NullLogger<Way4TrackSyncService>.Instance,
            timeProvider);

        var first = await syncService.SyncOnceAsync();
        Assert.True(first.Success);
        Assert.Equal(1, fetchCalls);
        Assert.Equal("AP39VC9015", Assert.Single(first.Vehicles).VehicleNo);

        timeProvider.Advance(TimeSpan.FromSeconds(30));
        var second = await syncService.SyncOnceAsync();
        Assert.True(second.Success);
        Assert.Equal(1, fetchCalls);
        Assert.Equal("AP39VC9015", Assert.Single(second.Vehicles).VehicleNo);

        timeProvider.Advance(TimeSpan.FromSeconds(30));
        var third = await syncService.SyncOnceAsync();
        Assert.True(third.Success);
        Assert.Equal(2, fetchCalls);
        Assert.Equal("AP39VC9015", Assert.Single(third.Vehicles).VehicleNo);
    }

    [Theory]
    [InlineData("", true, 28.5d, true, "MOVING")]
    [InlineData("IDLE", true, 12.0d, true, "MOVING")]
    [InlineData("RUNNING", true, null, null, "MOVING")]
    [InlineData("", true, 0d, true, "IDLE")]
    [InlineData("ONLINE", true, 0d, true, "IDLE")]
    [InlineData("IDLE", true, 0d, true, "IDLE")]
    [InlineData("", true, 0d, false, "STOP")]
    [InlineData("ONLINE", true, 0d, false, "STOP")]
    [InlineData("STOPPED", true, 0d, false, "STOP")]
    [InlineData("OFFLINE", false, 0d, false, "OFFLINE")]
    [InlineData("", false, null, null, "OFFLINE")]
    public void NormalizeStatus_ResolvesThreeStatesFromSpeedAndIgnition(
        string rawStatus,
        bool? powerOn,
        double? speedKmh,
        bool? ignitionOn,
        string expectedNormalizedStatus)
    {
        var result = Way4TrackJsonParser.NormalizeStatus(rawStatus, powerOn, speedKmh, ignitionOn);
        Assert.Equal(expectedNormalizedStatus, result);
    }

    [Fact]
    public void ParseLiveDataResponse_DerivesMovingIdleAndStoppedFromSpeedAndIgnition()
    {
        const string json = """
            {
              "root": {
                "VehicleData": [
                  {
                    "Vehicle_No": "AP39MV0001",
                    "Imeino": "111000000000001",
                    "Speed": "34.2",
                    "IGN": "ON",
                    "Power": "ON",
                    "Status": ""
                  },
                  {
                    "Vehicle_No": "AP39ID0002",
                    "Imeino": "111000000000002",
                    "Speed": "0",
                    "IGN": "ON",
                    "Power": "ON",
                    "Status": "ONLINE"
                  },
                  {
                    "Vehicle_No": "AP39ST0003",
                    "Imeino": "111000000000003",
                    "Speed": "0",
                    "IGN": "OFF",
                    "Power": "ON",
                    "Status": ""
                  }
                ]
              }
            }
            """;

        var parsed = Way4TrackJsonParser.ParseLiveDataResponse(
            json,
            new DateTimeOffset(2026, 12, 11, 5, 0, 0, TimeSpan.Zero),
            15);

        Assert.True(parsed.Success);
        Assert.Equal(3, parsed.Vehicles.Count);
        Assert.Equal("MOVING", parsed.Vehicles[0].NormalizedStatus);
        Assert.Equal("IDLE", parsed.Vehicles[1].NormalizedStatus);
        Assert.Equal("STOP", parsed.Vehicles[2].NormalizedStatus);
    }

    private sealed class MutableTimeProvider(DateTimeOffset initialUtcNow) : TimeProvider
    {
        private DateTimeOffset _utcNow = initialUtcNow;
        public override DateTimeOffset GetUtcNow() => _utcNow;
        public void Advance(TimeSpan delta) => _utcNow = _utcNow.Add(delta);
    }

    private sealed class StubWay4TrackClient(Func<Way4TrackFetchResult> responder) : IWay4TrackClient
    {
        public Task<Way4TrackFetchResult> FetchLiveVehiclesAsync(CancellationToken cancellationToken = default) =>
            Task.FromResult(responder());
    }

    private sealed class StubServiceScopeFactory : Microsoft.Extensions.DependencyInjection.IServiceScopeFactory
    {
        public Microsoft.Extensions.DependencyInjection.IServiceScope CreateScope() => new StubServiceScope();

        private sealed class StubServiceScope : Microsoft.Extensions.DependencyInjection.IServiceScope, IServiceProvider
        {
            public IServiceProvider ServiceProvider => this;
            public object? GetService(Type serviceType) => null;
            public void Dispose() { }
        }
    }

    private sealed class StubHttpMessageHandler(
        Func<HttpRequestMessage, Task<HttpResponseMessage>> responder) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request,
            CancellationToken cancellationToken) => responder(request);
    }
}

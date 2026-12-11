using BuddyCommand.Api.Models;

namespace BuddyCommand.Api.DTOs.Wall;

public record WallSiteOptionDto(
    Guid Id,
    string Name,
    SiteType SiteType);

public record WallLayoutDto(
    Guid Id,
    Guid SiteId,
    string SiteName,
    string Name,
    WallLayoutType LayoutType,
    string ConfigJson,
    int Version,
    bool IsPublished,
    int IdleTimeoutSeconds,
    Guid? UpdatedBy,
    string? UpdatedByName,
    DateTimeOffset UpdatedAt);

public record WallCctvTileDto(
    Guid Id,
    string Name,
    string SourceIdentifier,
    AssetStatus Status,
    DateTimeOffset? LastHeartbeat,
    double? HeartbeatAgeMinutes,
    bool IsStale,
    string GatewayStatus,
    string? WhepUrl);

public record WallFleetTileDto(
    Guid Id,
    string VehicleNumber,
    string TrackerId,
    string TripReference,
    decimal? LastLat,
    decimal? LastLng,
    DateTimeOffset? LastGpsAt,
    double? SignalAgeMinutes,
    bool IsStale,
    LoadStatus LoadStatus,
    DateTimeOffset? Eta,
    int DwellMinutes,
    string? TelemetryStatus = null,
    double? SpeedKmh = null,
    double? HeadingDegrees = null,
    bool? IgnitionOn = null,
    bool? PowerOn = null,
    double? FuelLevel = null,
    double? OdometerKm = null,
    double? ExternalVoltage = null,
    string? Location = null,
    string? VehicleType = null,
    string? DeviceModel = null,
    int? SatelliteCount = null,
    bool? GpsFixOn = null);

public record WallDashboardTileDto(
    Guid Id,
    string Name,
    string SourceIdentifier,
    AssetStatus Status,
    DateTimeOffset? LastValidDataAt,
    double? DataAgeMinutes,
    bool IsStale);

/// <summary>
/// Strictly sanitized alert summary for the shared touchscreen wall.
/// Never exposes incident_events, case notes, or assignee details.
/// </summary>
public record WallCriticalAlertDto(
    Guid Id,
    Guid SiteId,
    string SiteName,
    Guid? AssetId,
    string? AssetName,
    string? AssetSourceIdentifier,
    string Title,
    IncidentSeverity Severity,
    IncidentStatus Status,
    DateTimeOffset? AckDueAt,
    DateTimeOffset CreatedAt,
    bool IsOverdueAck);

public record WallStateDto(
    DateTimeOffset EvaluatedAtUtc,
    int StaleThresholdMinutes,
    Guid? SelectedSiteId,
    string? SelectedSiteName,
    IReadOnlyList<WallSiteOptionDto> Sites,
    bool HasPublishedLayout,
    WallLayoutDto? PublishedLayout,
    IReadOnlyList<WallCctvTileDto> CctvTiles,
    IReadOnlyList<WallFleetTileDto> FleetTiles,
    IReadOnlyList<WallDashboardTileDto> DashboardTiles,
    IReadOnlyList<WallCriticalAlertDto> CriticalAlerts,
    string FleetProviderStatus = "unconfigured",
    DateTimeOffset? FleetLastSyncedAtUtc = null);

public record CreateWallLayoutRequest(
    Guid SiteId,
    string Name,
    WallLayoutType LayoutType,
    string? ConfigJson = null,
    int IdleTimeoutSeconds = 60,
    bool PublishImmediately = false);

public record WallRollbackResultDto(
    WallLayoutDto PublishedLayout,
    WallLayoutDto? ReplacedLayout,
    string Message);

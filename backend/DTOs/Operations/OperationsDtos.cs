using BuddyCommand.Api.Models;

namespace BuddyCommand.Api.DTOs.Operations;

public record OperationsSiteOptionDto(
    Guid Id,
    string Name,
    SiteType SiteType);

// =============================================================================
// CCTV Management
// =============================================================================

public record CctvRecorderDto(
    Guid Id,
    Guid SiteId,
    string SiteName,
    string Name,
    string SourceIdentifier,
    AssetStatus Status,
    DateTimeOffset? LastHeartbeat,
    DateTimeOffset? LastValidDataAt,
    double? HeartbeatAgeMinutes,
    bool IsStale,
    string OwnerName,
    string SupportContact);

public record CctvChannelDto(
    Guid Id,
    Guid SiteId,
    string SiteName,
    string Name,
    string SourceIdentifier,
    string? LinkedRecorderName,
    string? LinkedRecorderIdentifier,
    AssetStatus Status,
    DateTimeOffset? LastHeartbeat,
    DateTimeOffset? LastValidDataAt,
    double? HeartbeatAgeMinutes,
    bool IsStale,
    string OwnerName,
    string SupportContact,
    string GatewayStatus,
    string? WhepUrl);

public record CctvSummaryDto(
    int TotalChannels,
    int OnlineChannels,
    int DegradedOrOfflineChannels,
    int StaleChannels,
    int RecorderCount);

public record CctvChannelsResponseDto(
    DateTimeOffset EvaluatedAtUtc,
    int StaleThresholdMinutes,
    IReadOnlyList<OperationsSiteOptionDto> Sites,
    CctvSummaryDto Summary,
    IReadOnlyList<CctvRecorderDto> Recorders,
    IReadOnlyList<CctvChannelDto> Channels);

public record CctvStreamSessionDto(
    Guid SessionId,
    Guid ChannelId,
    Guid SiteId,
    string SiteName,
    string ChannelName,
    string SourceIdentifier,
    AssetStatus ChannelStatus,
    string GatewayStatus,
    string? WhepUrl,
    string Message,
    DateTimeOffset IssuedAt,
    DateTimeOffset ExpiresAt);

public record CctvHealthCheckRequest(
    AssetStatus? Status = null,
    string? Note = null);

// =============================================================================
// Fleet GPS Monitoring
// =============================================================================

public record FleetVehicleAssetOptionDto(
    Guid Id,
    Guid SiteId,
    string Name,
    string SourceIdentifier,
    AssetStatus Status);

public record FleetTripDto(
    Guid Id,
    Guid? AssetId,
    string? AssetName,
    AssetStatus? AssetStatus,
    Guid SiteId,
    string SiteName,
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
    int DwellMinutes);

public record FleetSummaryDto(
    int TotalTrips,
    int LoadedCount,
    int EmptyCount,
    int UnknownLoadCount,
    int StaleTrackersCount);

public record FleetTripsResponseDto(
    DateTimeOffset EvaluatedAtUtc,
    int StaleThresholdMinutes,
    IReadOnlyList<OperationsSiteOptionDto> Sites,
    IReadOnlyList<FleetVehicleAssetOptionDto> VehicleAssets,
    FleetSummaryDto Summary,
    IReadOnlyList<FleetTripDto> Trips);

public record CreateFleetTripRequest(
    Guid SiteId,
    Guid? AssetId,
    string VehicleNumber,
    string TrackerId,
    string TripReference,
    LoadStatus LoadStatus,
    DateTimeOffset? Eta,
    int DwellMinutes = 0,
    decimal? LastLat = null,
    decimal? LastLng = null,
    DateTimeOffset? LastGpsAt = null);

public record UpdateFleetTripRequest(
    Guid? SiteId = null,
    Guid? AssetId = null,
    bool ClearAssetLink = false,
    string? VehicleNumber = null,
    string? TrackerId = null,
    string? TripReference = null,
    LoadStatus? LoadStatus = null,
    DateTimeOffset? Eta = null,
    bool ClearEta = false,
    int? DwellMinutes = null);

public record RecordGpsFixRequest(
    decimal Lat,
    decimal Lng,
    DateTimeOffset? ObservedAt = null,
    LoadStatus? LoadStatus = null,
    int? DwellMinutes = null);

public record GpsFixResultDto(
    FleetTripDto Trip,
    bool IgnoredAsLateFix,
    string? Reason);

// =============================================================================
// Application Dashboards Catalogue
// =============================================================================

public record DashboardReportDto(
    Guid Id,
    Guid SiteId,
    string SiteName,
    string Name,
    string SourceIdentifier,
    string OwnerName,
    string SupportContact,
    AssetStatus Status,
    DateTimeOffset? LastHeartbeat,
    DateTimeOffset? LastValidDataAt,
    double? DataAgeMinutes,
    bool IsStale);

public record DashboardsSummaryDto(
    int TotalReports,
    int OnlineReports,
    int DegradedOrOfflineReports,
    int StaleReports);

public record DashboardsCatalogueResponseDto(
    DateTimeOffset EvaluatedAtUtc,
    int StaleThresholdMinutes,
    IReadOnlyList<OperationsSiteOptionDto> Sites,
    DashboardsSummaryDto Summary,
    IReadOnlyList<DashboardReportDto> Reports);

public record DashboardRefreshCheckRequest(
    AssetStatus? Status = null,
    string? Note = null);

using BuddyCommand.Api.DTOs.Operations;
using BuddyCommand.Api.Models;

namespace BuddyCommand.Api.DTOs.Health;

public record IntegrationSourceHealthDto(
    Guid Id,
    Guid SiteId,
    string SiteName,
    AssetType AssetType,
    string Name,
    string SourceIdentifier,
    AssetStatus Status,
    DateTimeOffset? LastHeartbeat,
    DateTimeOffset? LastValidDataAt,
    double? HeartbeatAgeMinutes,
    double? DataAgeMinutes,
    bool IsStale,
    string OwnerName,
    string SupportContact);

public record HealthSummaryDto(
    int TotalSources,
    int OnlineSources,
    int DegradedOrOfflineSources,
    int StaleSources);

public record HealthSourcesResponseDto(
    DateTimeOffset EvaluatedAtUtc,
    int StaleThresholdMinutes,
    IReadOnlyList<OperationsSiteOptionDto> Sites,
    HealthSummaryDto Summary,
    IReadOnlyList<IntegrationSourceHealthDto> Sources);

public record RetrySourceHealthRequest(
    string? Note = null);

public record RetrySourceHealthResultDto(
    IntegrationSourceHealthDto Source,
    string RetriedByName,
    string RetriedByEmail,
    DateTimeOffset RetriedAtUtc);

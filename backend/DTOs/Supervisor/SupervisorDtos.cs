using BuddyCommand.Api.DTOs.Incidents;
using BuddyCommand.Api.Models;

namespace BuddyCommand.Api.DTOs.Supervisor;

public record SupervisorKpisDto(
    int ActiveDuties,
    int UncoveredDuties,
    int CriticalAwaitingAck,
    int OverdueCases,
    int UnhealthyOrStaleSources);

public record SupervisorCoverageItemDto(
    Guid DutyId,
    Guid ShiftId,
    string ShiftName,
    string SiteName,
    DutyType DutyType,
    string AssetGroupName,
    Guid PrimaryUserId,
    string PrimaryUserName,
    bool PrimaryUserActive,
    Guid? BackupUserId,
    string? BackupUserName,
    HandoverStatus HandoverStatus,
    DateTimeOffset? AcceptedAt,
    bool IsUncovered,
    string? UncoveredReason,
    bool HasPrimaryConflict,
    string? ConflictDetails);

public record UnhealthyAssetDto(
    Guid AssetId,
    Guid SiteId,
    string SiteName,
    AssetType AssetType,
    string Name,
    string SourceIdentifier,
    AssetStatus Status,
    DateTimeOffset? LastHeartbeat,
    DateTimeOffset? LastValidDataAt,
    bool IsStale,
    double? MinutesSinceValidData,
    string OwnerName,
    string SupportContact);

public record SupervisorOverviewDto(
    DateTimeOffset EvaluatedAtUtc,
    int StaleThresholdMinutes,
    SupervisorKpisDto Kpis,
    IReadOnlyList<IncidentDto> CriticalAndOverdueAlerts,
    IReadOnlyList<SupervisorCoverageItemDto> CoverageSummary,
    IReadOnlyList<UnhealthyAssetDto> UnhealthySources);

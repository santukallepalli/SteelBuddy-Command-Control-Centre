using BuddyCommand.Api.Models;

namespace BuddyCommand.Api.DTOs.Shifts;

public record ShiftSummaryDto(
    Guid Id,
    Guid SiteId,
    string SiteName,
    string Name,
    DateTimeOffset StartTime,
    DateTimeOffset EndTime,
    ShiftStatus Status,
    DateTimeOffset CreatedAt,
    int DutyCount,
    int UncoveredDutyCount,
    int ConflictingPrimaryCount);

public record CreateShiftRequest(
    Guid SiteId,
    string Name,
    DateTimeOffset StartTime,
    DateTimeOffset EndTime,
    ShiftStatus Status = ShiftStatus.Scheduled);

public record UpdateShiftRequest(
    string? Name,
    DateTimeOffset? StartTime,
    DateTimeOffset? EndTime,
    ShiftStatus? Status);

public record CopyShiftRequest(
    string Name,
    DateTimeOffset StartTime,
    DateTimeOffset EndTime,
    Guid? TargetSiteId = null,
    ShiftStatus Status = ShiftStatus.Scheduled);

public record ShiftDutyDto(
    Guid Id,
    Guid ShiftId,
    DutyType DutyType,
    string AssetGroupName,
    Guid PrimaryUserId,
    string PrimaryUserName,
    string PrimaryUserEmail,
    bool PrimaryUserActive,
    Guid? BackupUserId,
    string? BackupUserName,
    string? BackupUserEmail,
    HandoverStatus HandoverStatus,
    DateTimeOffset? AcceptedAt,
    bool IsUncovered,
    string? UncoveredReason,
    bool HasPrimaryConflict,
    string? ConflictDetails);

public record CreateShiftDutyRequest(
    DutyType DutyType,
    string AssetGroupName,
    Guid PrimaryUserId,
    Guid? BackupUserId,
    HandoverStatus HandoverStatus = HandoverStatus.Pending);

public record UpdateShiftDutyRequest(
    DutyType? DutyType,
    string? AssetGroupName,
    Guid? PrimaryUserId,
    Guid? BackupUserId,
    bool ClearBackupUser = false,
    HandoverStatus? HandoverStatus = null);

public record TransferDutyRequest(
    Guid TargetUserId,
    string? Reason);

public record TransferDutyResponse(
    ShiftDutyDto Duty,
    Guid PreviousPrimaryUserId,
    Guid NewPrimaryUserId,
    int ReassignedIncidentCount);

public record EligibleEngineerDto(
    Guid Id,
    string FullName,
    string Email,
    IReadOnlyList<string> Roles,
    IReadOnlyList<string> SiteNames,
    bool HasGlobalSiteAccess);

public record ScopedAssetDto(
    Guid Id,
    Guid SiteId,
    string SiteName,
    AssetType AssetType,
    string Name,
    string SourceIdentifier,
    AssetStatus Status,
    string OwnerName,
    string SupportContact,
    DateTimeOffset? LastHeartbeat,
    DateTimeOffset? LastValidDataAt);

public record ScopedTripDto(
    Guid Id,
    Guid? AssetId,
    string VehicleNumber,
    string TrackerId,
    string TripReference,
    Guid SiteId,
    string SiteName,
    decimal? LastLat,
    decimal? LastLng,
    DateTimeOffset? LastGpsAt,
    LoadStatus LoadStatus,
    DateTimeOffset? Eta,
    int DwellMinutes);

public record UrgentIncidentDto(
    Guid Id,
    Guid SiteId,
    string SiteName,
    Guid? AssetId,
    string? AssetName,
    string Title,
    IncidentSeverity Severity,
    IncidentStatus Status,
    Guid? AssignedUserId,
    string? AssignedUserName,
    DateTimeOffset? AckDueAt,
    DateTimeOffset? AcknowledgedAt,
    string? NextAction,
    DateTimeOffset CreatedAt);

public record MyShiftDutyGroupDto(
    Guid DutyId,
    DutyType DutyType,
    string AssetGroupName,
    HandoverStatus HandoverStatus,
    DateTimeOffset? AcceptedAt,
    string? BackupUserName,
    int AssetCount,
    int HealthyAssetCount,
    int AttentionAssetCount,
    IReadOnlyList<ScopedAssetDto> Assets,
    IReadOnlyList<ScopedTripDto> Trips);

public record MyShiftDto(
    bool HasActiveShift,
    Guid TargetUserId,
    string TargetUserName,
    string TargetUserEmail,
    ShiftSummaryDto? Shift,
    IReadOnlyList<UrgentIncidentDto> UrgentIncidents,
    IReadOnlyList<MyShiftDutyGroupDto> DutyGroups);

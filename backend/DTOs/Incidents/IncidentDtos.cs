using BuddyCommand.Api.Models;

namespace BuddyCommand.Api.DTOs.Incidents;

public record IncidentDto(
    Guid Id,
    Guid SiteId,
    string SiteName,
    Guid? AssetId,
    string? AssetName,
    string? AssetSourceIdentifier,
    string Title,
    IncidentSeverity Severity,
    IncidentStatus Status,
    Guid? AssignedUserId,
    string? AssignedUserName,
    DateTimeOffset? AckDueAt,
    DateTimeOffset? AcknowledgedAt,
    DateTimeOffset? ResolvedAt,
    string? NextAction,
    DateTimeOffset CreatedAt,
    bool IsOverdueAck,
    double? AckDurationMinutes,
    double? ResolutionDurationMinutes);

public record IncidentEventDto(
    Guid Id,
    Guid IncidentId,
    Guid? ActorUserId,
    string? ActorUserName,
    IncidentEventType EventType,
    string Message,
    string? EvidenceRef,
    DateTimeOffset CreatedAt);

public record IncidentDetailDto(
    IncidentDto Incident,
    IReadOnlyList<IncidentEventDto> Events);

public record CreateIncidentRequest(
    Guid SiteId,
    Guid? AssetId,
    string Title,
    IncidentSeverity Severity,
    string? NextAction,
    DateTimeOffset? AckDueAt);

public record AcknowledgeIncidentRequest(
    string? Note = null);

public record AddIncidentNoteRequest(
    string Message,
    string? EvidenceRef = null,
    string? NextAction = null,
    bool StartInvestigation = true);

public record ReassignIncidentRequest(
    Guid TargetUserId,
    string? Reason = null);

public record EscalateIncidentRequest(
    string? Reason = null);

public record ResolveIncidentRequest(
    string ResolutionSummary,
    string? EvidenceRef = null);

public record CloseIncidentRequest(
    string? ClosureNotes = null);

public record AcceptHandoverRequest(
    string? Note = null);

public record IncidentContextSiteDto(
    Guid Id,
    string Name,
    SiteType SiteType);

public record IncidentContextAssetDto(
    Guid Id,
    Guid SiteId,
    string Name,
    string SourceIdentifier,
    AssetType AssetType,
    AssetStatus Status);

public record IncidentFormContextDto(
    IReadOnlyList<IncidentContextSiteDto> Sites,
    IReadOnlyList<IncidentContextAssetDto> Assets);

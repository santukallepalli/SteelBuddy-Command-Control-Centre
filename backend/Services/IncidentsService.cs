using BuddyCommand.Api.Data;
using BuddyCommand.Api.DTOs.Incidents;
using BuddyCommand.Api.DTOs.Shifts;
using BuddyCommand.Api.DTOs.Supervisor;
using BuddyCommand.Api.Exceptions;
using BuddyCommand.Api.Models;
using BuddyCommand.Api.Options;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace BuddyCommand.Api.Services;

public interface IIncidentsService
{
    Task<IncidentFormContextDto> GetFormContextAsync(Guid userId, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<IncidentDto>> GetIncidentsAsync(Guid userId, Guid? siteId, IncidentSeverity? severity, IncidentStatus? status, bool overdueOnly, CancellationToken cancellationToken = default);
    Task<IncidentDetailDto> GetIncidentDetailAsync(Guid incidentId, Guid userId, CancellationToken cancellationToken = default);
    Task<IncidentDetailDto> CreateIncidentAsync(CreateIncidentRequest request, Guid actingUserId, CancellationToken cancellationToken = default);
    Task<IncidentDetailDto> AcknowledgeIncidentAsync(Guid incidentId, AcknowledgeIncidentRequest request, Guid actingUserId, CancellationToken cancellationToken = default);
    Task<IncidentDetailDto> AddNoteAsync(Guid incidentId, AddIncidentNoteRequest request, Guid actingUserId, CancellationToken cancellationToken = default);
    Task<IncidentDetailDto> ReassignIncidentAsync(Guid incidentId, ReassignIncidentRequest request, Guid actingUserId, CancellationToken cancellationToken = default);
    Task<IncidentDetailDto> EscalateIncidentAsync(Guid incidentId, EscalateIncidentRequest request, Guid actingUserId, CancellationToken cancellationToken = default);
    Task<IncidentDetailDto> ResolveIncidentAsync(Guid incidentId, ResolveIncidentRequest request, Guid actingUserId, CancellationToken cancellationToken = default);
    Task<IncidentDetailDto> CloseIncidentAsync(Guid incidentId, CloseIncidentRequest request, Guid actingUserId, bool isSupervisorOrAdmin, CancellationToken cancellationToken = default);
    Task<ShiftDutyDto> AcceptHandoverAsync(Guid dutyId, AcceptHandoverRequest request, Guid actingUserId, bool isSupervisorOrAdmin, CancellationToken cancellationToken = default);
    Task<SupervisorOverviewDto> GetSupervisorOverviewAsync(Guid userId, Guid? siteId, Guid? shiftId, CancellationToken cancellationToken = default);
}

public class IncidentsService(
    AppDbContext dbContext,
    IAuditService auditService,
    IOptions<OperationsOptions> operationsOptionsAccessor) : IIncidentsService
{
    private readonly OperationsOptions _operationsOptions = operationsOptionsAccessor.Value;

    public async Task<IncidentFormContextDto> GetFormContextAsync(
        Guid userId,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var (hasGlobalAccess, permittedSiteIds) = await ResolveUserSiteScopeAsync(userId, now, cancellationToken);

        var sitesQuery = dbContext.Sites.Where(s => s.IsActive).AsNoTracking();
        var assetsQuery = dbContext.Assets.AsNoTracking();

        if (!hasGlobalAccess)
        {
            sitesQuery = sitesQuery.Where(s => permittedSiteIds.Contains(s.Id));
            assetsQuery = assetsQuery.Where(a => permittedSiteIds.Contains(a.SiteId));
        }

        var sites = await sitesQuery
            .OrderBy(s => s.Name)
            .Select(s => new IncidentContextSiteDto(s.Id, s.Name, s.SiteType))
            .ToListAsync(cancellationToken);

        var assets = await assetsQuery
            .OrderBy(a => a.Name)
            .Select(a => new IncidentContextAssetDto(a.Id, a.SiteId, a.Name, a.SourceIdentifier, a.AssetType, a.Status))
            .ToListAsync(cancellationToken);

        return new IncidentFormContextDto(sites, assets);
    }

    public async Task<IReadOnlyList<IncidentDto>> GetIncidentsAsync(
        Guid userId,
        Guid? siteId,
        IncidentSeverity? severity,
        IncidentStatus? status,
        bool overdueOnly,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var (hasGlobalAccess, permittedSiteIds) = await ResolveUserSiteScopeAsync(userId, now, cancellationToken);

        var query = dbContext.Incidents
            .Include(i => i.Site)
            .Include(i => i.Asset)
            .Include(i => i.AssignedUser)
            .AsNoTracking();

        if (!hasGlobalAccess)
        {
            query = query.Where(i =>
                i.AssignedUserId == userId ||
                permittedSiteIds.Contains(i.SiteId));
        }

        if (siteId.HasValue)
        {
            query = query.Where(i => i.SiteId == siteId.Value);
        }

        if (severity.HasValue)
        {
            query = query.Where(i => i.Severity == severity.Value);
        }

        if (status.HasValue)
        {
            query = query.Where(i => i.Status == status.Value);
        }

        var incidents = await query.ToListAsync(cancellationToken);

        var mapped = incidents
            .Select(i => MapIncidentDto(i, now))
            .Where(dto => !overdueOnly || dto.IsOverdueAck)
            .OrderByDescending(dto => dto.Status != IncidentStatus.Resolved && dto.Status != IncidentStatus.Closed)
            .ThenBy(dto => ShiftEvaluationHelper.SeverityRank(dto.Severity))
            .ThenByDescending(dto => dto.IsOverdueAck)
            .ThenByDescending(dto => dto.CreatedAt)
            .ToList();

        return mapped;
    }

    public async Task<IncidentDetailDto> GetIncidentDetailAsync(
        Guid incidentId,
        Guid userId,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var (hasGlobalAccess, permittedSiteIds) = await ResolveUserSiteScopeAsync(userId, now, cancellationToken);

        var incident = await LoadIncidentWithEventsAsync(incidentId, cancellationToken)
            ?? throw new NotFoundException("Incident not found.");

        if (!hasGlobalAccess &&
            incident.AssignedUserId != userId &&
            !permittedSiteIds.Contains(incident.SiteId))
        {
            throw new ForbiddenException("You do not have site or assignment access to view this incident.");
        }

        return MapIncidentDetailDto(incident, now);
    }

    public async Task<IncidentDetailDto> CreateIncidentAsync(
        CreateIncidentRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.Title))
        {
            throw new ValidationException("Incident title is required.");
        }

        var now = DateTimeOffset.UtcNow;
        var (hasGlobalAccess, permittedSiteIds) = await ResolveUserSiteScopeAsync(actingUserId, now, cancellationToken);
        if (!hasGlobalAccess && !permittedSiteIds.Contains(request.SiteId))
        {
            throw new ForbiddenException("You do not have site clearance to log incidents for this site.");
        }

        var site = await dbContext.Sites
            .FirstOrDefaultAsync(s => s.Id == request.SiteId, cancellationToken)
            ?? throw new NotFoundException("Target site not found.");

        Asset? asset = null;
        if (request.AssetId.HasValue)
        {
            asset = await dbContext.Assets
                .FirstOrDefaultAsync(a => a.Id == request.AssetId.Value, cancellationToken)
                ?? throw new NotFoundException("Target asset not found.");

            if (asset.SiteId != request.SiteId)
            {
                throw new ValidationException("Selected asset does not belong to the target site.");
            }
        }

        var ackDueAt = request.AckDueAt?.ToUniversalTime() ?? now.AddMinutes(DefaultAckMinutes(request.Severity));

        var assignedUserId = await ResolveInitialOwnerAsync(request.SiteId, asset?.AssetType, now, cancellationToken);

        var incident = new Incident
        {
            Id = Guid.NewGuid(),
            SiteId = request.SiteId,
            AssetId = request.AssetId,
            Title = request.Title.Trim(),
            Severity = request.Severity,
            Status = IncidentStatus.Open,
            AssignedUserId = assignedUserId,
            AckDueAt = ackDueAt,
            NextAction = string.IsNullOrWhiteSpace(request.NextAction) ? null : request.NextAction.Trim(),
            CreatedAt = now
        };

        dbContext.Incidents.Add(incident);
        dbContext.IncidentEvents.Add(new IncidentEvent
        {
            Id = Guid.NewGuid(),
            IncidentId = incident.Id,
            ActorUserId = actingUserId,
            EventType = IncidentEventType.Created,
            Message = $"Incident logged at {site.Name}" +
                      (asset is not null ? $" for {asset.Name} ({asset.SourceIdentifier})." : ".") +
                      (assignedUserId.HasValue ? " Auto-routed to active on-duty owner." : " No active owner available."),
            EvidenceRef = asset?.SourceIdentifier,
            CreatedAt = now
        });

        auditService.Stage(
            actingUserId,
            "incident.created",
            "Incident",
            incident.Id.ToString(),
            new
            {
                incident.SiteId,
                incident.AssetId,
                incident.Title,
                severity = incident.Severity.ToString(),
                incident.AssignedUserId
            });

        await dbContext.SaveChangesAsync(cancellationToken);

        var loaded = await LoadIncidentWithEventsAsync(incident.Id, cancellationToken);
        return MapIncidentDetailDto(loaded!, DateTimeOffset.UtcNow);
    }

    public async Task<IncidentDetailDto> AcknowledgeIncidentAsync(
        Guid incidentId,
        AcknowledgeIncidentRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        var incident = await LoadIncidentWithEventsAsync(incidentId, cancellationToken)
            ?? throw new NotFoundException("Incident not found.");

        var now = DateTimeOffset.UtcNow;
        await EnsureIncidentMutationPermittedAsync(incident, actingUserId, now, allowAssignedUser: true, cancellationToken);

        if (incident.Status != IncidentStatus.Open)
        {
            throw new ValidationException($"Only 'Open' incidents can be acknowledged (current status: {incident.Status}).");
        }

        incident.Status = IncidentStatus.Acknowledged;
        incident.AcknowledgedAt ??= now;
        incident.AssignedUserId ??= actingUserId;

        var noteText = string.IsNullOrWhiteSpace(request.Note)
            ? "Alert acknowledged and claimed for operational follow-up."
            : request.Note.Trim();

        dbContext.IncidentEvents.Add(new IncidentEvent
        {
            Id = Guid.NewGuid(),
            IncidentId = incident.Id,
            ActorUserId = actingUserId,
            EventType = IncidentEventType.Acknowledged,
            Message = noteText,
            CreatedAt = now
        });

        auditService.Stage(
            actingUserId,
            "incident.acknowledged",
            "Incident",
            incident.Id.ToString(),
            new { incident.Status, incident.AcknowledgedAt });

        await dbContext.SaveChangesAsync(cancellationToken);

        var reloaded = await LoadIncidentWithEventsAsync(incident.Id, cancellationToken);
        return MapIncidentDetailDto(reloaded!, DateTimeOffset.UtcNow);
    }

    public async Task<IncidentDetailDto> AddNoteAsync(
        Guid incidentId,
        AddIncidentNoteRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.Message))
        {
            throw new ValidationException("Note message is required.");
        }

        var incident = await LoadIncidentWithEventsAsync(incidentId, cancellationToken)
            ?? throw new NotFoundException("Incident not found.");

        var now = DateTimeOffset.UtcNow;
        await EnsureIncidentMutationPermittedAsync(incident, actingUserId, now, allowAssignedUser: true, cancellationToken);

        if (incident.Status == IncidentStatus.Closed)
        {
            throw new ValidationException("Closed incidents are immutable and cannot accept new operational notes.");
        }

        if (!string.IsNullOrWhiteSpace(request.NextAction))
        {
            incident.NextAction = request.NextAction.Trim();
        }

        if (request.StartInvestigation && incident.Status == IncidentStatus.Acknowledged)
        {
            incident.Status = IncidentStatus.Investigating;
        }

        dbContext.IncidentEvents.Add(new IncidentEvent
        {
            Id = Guid.NewGuid(),
            IncidentId = incident.Id,
            ActorUserId = actingUserId,
            EventType = IncidentEventType.NoteAdded,
            Message = request.Message.Trim(),
            EvidenceRef = string.IsNullOrWhiteSpace(request.EvidenceRef) ? null : request.EvidenceRef.Trim(),
            CreatedAt = now
        });

        auditService.Stage(
            actingUserId,
            "incident.note_added",
            "Incident",
            incident.Id.ToString(),
            new { status = incident.Status.ToString(), hasEvidenceRef = !string.IsNullOrWhiteSpace(request.EvidenceRef) });

        await dbContext.SaveChangesAsync(cancellationToken);

        var reloaded = await LoadIncidentWithEventsAsync(incident.Id, cancellationToken);
        return MapIncidentDetailDto(reloaded!, DateTimeOffset.UtcNow);
    }

    public async Task<IncidentDetailDto> ReassignIncidentAsync(
        Guid incidentId,
        ReassignIncidentRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        var incident = await LoadIncidentWithEventsAsync(incidentId, cancellationToken)
            ?? throw new NotFoundException("Incident not found.");

        var now = DateTimeOffset.UtcNow;
        await EnsureIncidentMutationPermittedAsync(incident, actingUserId, now, allowAssignedUser: false, cancellationToken);

        if (incident.Status == IncidentStatus.Closed)
        {
            throw new ValidationException("Closed incidents cannot be reassigned.");
        }

        var targetUser = await dbContext.Users
            .FirstOrDefaultAsync(u => u.Id == request.TargetUserId, cancellationToken)
            ?? throw new NotFoundException("Target user not found.");

        if (!targetUser.IsActive)
        {
            throw new ValidationException($"User '{targetUser.FullName}' is deactivated.");
        }

        var previousOwnerId = incident.AssignedUserId;
        incident.AssignedUserId = targetUser.Id;

        var reasonText = string.IsNullOrWhiteSpace(request.Reason)
            ? $"Ownership reassigned to {targetUser.FullName}."
            : $"Ownership reassigned to {targetUser.FullName}. Reason: {request.Reason.Trim()}";

        dbContext.IncidentEvents.Add(new IncidentEvent
        {
            Id = Guid.NewGuid(),
            IncidentId = incident.Id,
            ActorUserId = actingUserId,
            EventType = IncidentEventType.Reassigned,
            Message = reasonText,
            CreatedAt = now
        });

        auditService.Stage(
            actingUserId,
            "incident.reassigned",
            "Incident",
            incident.Id.ToString(),
            new { previousOwnerId, newOwnerId = targetUser.Id, request.Reason });

        await dbContext.SaveChangesAsync(cancellationToken);

        var reloaded = await LoadIncidentWithEventsAsync(incident.Id, cancellationToken);
        return MapIncidentDetailDto(reloaded!, DateTimeOffset.UtcNow);
    }

    public async Task<IncidentDetailDto> EscalateIncidentAsync(
        Guid incidentId,
        EscalateIncidentRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        var incident = await LoadIncidentWithEventsAsync(incidentId, cancellationToken)
            ?? throw new NotFoundException("Incident not found.");

        var now = DateTimeOffset.UtcNow;
        await EnsureIncidentMutationPermittedAsync(incident, actingUserId, now, allowAssignedUser: true, cancellationToken);

        if (incident.Status is IncidentStatus.Resolved or IncidentStatus.Closed)
        {
            throw new ValidationException("Resolved or closed incidents cannot be escalated.");
        }

        var dutyType = incident.Asset is not null
            ? ShiftEvaluationHelper.MapAssetTypeToDutyType(incident.Asset.AssetType)
            : null;

        Guid? escalationTargetId = null;
        string targetDescription = "Shift Supervisor";

        var activeDuties = await dbContext.ShiftDuties
            .Include(d => d.Shift)
            .Include(d => d.BackupUser)
            .Where(d => d.Shift.Status == ShiftStatus.Active && d.Shift.SiteId == incident.SiteId)
            .ToListAsync(cancellationToken);

        var matchingDuty = dutyType.HasValue
            ? activeDuties.FirstOrDefault(d => d.DutyType == dutyType.Value)
            : activeDuties.FirstOrDefault(d => d.PrimaryUserId == incident.AssignedUserId);

        if (matchingDuty?.BackupUser is { IsActive: true } backup &&
            incident.AssignedUserId != backup.Id)
        {
            escalationTargetId = backup.Id;
            targetDescription = $"backup engineer {backup.FullName}";
        }
        else
        {
            var supervisorId = await FindActiveSupervisorIdAsync(incident.SiteId, now, cancellationToken);
            if (supervisorId.HasValue)
            {
                escalationTargetId = supervisorId.Value;
                var supervisor = await dbContext.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == supervisorId.Value, cancellationToken);
                if (supervisor is not null)
                {
                    targetDescription = $"Shift Supervisor {supervisor.FullName}";
                }
            }
        }

        if (escalationTargetId.HasValue)
        {
            incident.AssignedUserId = escalationTargetId.Value;
        }

        var message = $"Incident escalated to {targetDescription}." +
                      (string.IsNullOrWhiteSpace(request.Reason) ? string.Empty : $" Reason: {request.Reason.Trim()}");

        dbContext.IncidentEvents.Add(new IncidentEvent
        {
            Id = Guid.NewGuid(),
            IncidentId = incident.Id,
            ActorUserId = actingUserId,
            EventType = IncidentEventType.Escalated,
            Message = message,
            CreatedAt = now
        });

        auditService.Stage(
            actingUserId,
            "incident.escalated",
            "Incident",
            incident.Id.ToString(),
            new { escalatedToUserId = escalationTargetId, request.Reason });

        await dbContext.SaveChangesAsync(cancellationToken);

        var reloaded = await LoadIncidentWithEventsAsync(incident.Id, cancellationToken);
        return MapIncidentDetailDto(reloaded!, DateTimeOffset.UtcNow);
    }

    public async Task<IncidentDetailDto> ResolveIncidentAsync(
        Guid incidentId,
        ResolveIncidentRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.ResolutionSummary))
        {
            throw new ValidationException("Resolution summary is required.");
        }

        var incident = await LoadIncidentWithEventsAsync(incidentId, cancellationToken)
            ?? throw new NotFoundException("Incident not found.");

        var now = DateTimeOffset.UtcNow;
        await EnsureIncidentMutationPermittedAsync(incident, actingUserId, now, allowAssignedUser: true, cancellationToken);

        if (incident.Status is IncidentStatus.Resolved or IncidentStatus.Closed)
        {
            throw new ValidationException($"Incident is already {incident.Status}.");
        }

        incident.AcknowledgedAt ??= now;
        incident.ResolvedAt = now;
        incident.Status = IncidentStatus.Resolved;

        dbContext.IncidentEvents.Add(new IncidentEvent
        {
            Id = Guid.NewGuid(),
            IncidentId = incident.Id,
            ActorUserId = actingUserId,
            EventType = IncidentEventType.Resolved,
            Message = request.ResolutionSummary.Trim(),
            EvidenceRef = string.IsNullOrWhiteSpace(request.EvidenceRef) ? null : request.EvidenceRef.Trim(),
            CreatedAt = now
        });

        auditService.Stage(
            actingUserId,
            "incident.resolved",
            "Incident",
            incident.Id.ToString(),
            new { incident.ResolvedAt, evidenceRef = request.EvidenceRef });

        await dbContext.SaveChangesAsync(cancellationToken);

        var reloaded = await LoadIncidentWithEventsAsync(incident.Id, cancellationToken);
        return MapIncidentDetailDto(reloaded!, DateTimeOffset.UtcNow);
    }

    public async Task<IncidentDetailDto> CloseIncidentAsync(
        Guid incidentId,
        CloseIncidentRequest request,
        Guid actingUserId,
        bool isSupervisorOrAdmin,
        CancellationToken cancellationToken = default)
    {
        var incident = await LoadIncidentWithEventsAsync(incidentId, cancellationToken)
            ?? throw new NotFoundException("Incident not found.");

        var now = DateTimeOffset.UtcNow;
        await EnsureIncidentMutationPermittedAsync(incident, actingUserId, now, allowAssignedUser: true, cancellationToken);

        if (incident.Status != IncidentStatus.Resolved)
        {
            throw new ValidationException("Incident must be marked Resolved before it can be closed.");
        }

        if (incident.Severity == IncidentSeverity.Critical && !isSupervisorOrAdmin)
        {
            throw new ForbiddenException("Critical incidents require ShiftSupervisor or PlatformAdmin closure review.");
        }

        if (incident.Severity == IncidentSeverity.Critical)
        {
            dbContext.IncidentEvents.Add(new IncidentEvent
            {
                Id = Guid.NewGuid(),
                IncidentId = incident.Id,
                ActorUserId = actingUserId,
                EventType = IncidentEventType.ClosureReviewed,
                Message = string.IsNullOrWhiteSpace(request.ClosureNotes)
                    ? "Supervisor closure review approved for Critical incident."
                    : $"Supervisor closure review approved: {request.ClosureNotes.Trim()}",
                CreatedAt = now
            });
        }

        incident.Status = IncidentStatus.Closed;
        dbContext.IncidentEvents.Add(new IncidentEvent
        {
            Id = Guid.NewGuid(),
            IncidentId = incident.Id,
            ActorUserId = actingUserId,
            EventType = IncidentEventType.Closed,
            Message = string.IsNullOrWhiteSpace(request.ClosureNotes)
                ? "Incident closed."
                : request.ClosureNotes.Trim(),
            CreatedAt = now.AddMilliseconds(1)
        });

        auditService.Stage(
            actingUserId,
            "incident.closed",
            "Incident",
            incident.Id.ToString(),
            new { severity = incident.Severity.ToString(), supervisorReviewed = incident.Severity == IncidentSeverity.Critical });

        await dbContext.SaveChangesAsync(cancellationToken);

        var reloaded = await LoadIncidentWithEventsAsync(incident.Id, cancellationToken);
        return MapIncidentDetailDto(reloaded!, DateTimeOffset.UtcNow);
    }

    public async Task<ShiftDutyDto> AcceptHandoverAsync(
        Guid dutyId,
        AcceptHandoverRequest request,
        Guid actingUserId,
        bool isSupervisorOrAdmin,
        CancellationToken cancellationToken = default)
    {
        var duty = await dbContext.ShiftDuties
            .Include(d => d.Shift)
                .ThenInclude(s => s.Site)
            .Include(d => d.PrimaryUser)
                .ThenInclude(u => u.UserRoles)
            .Include(d => d.BackupUser)
            .FirstOrDefaultAsync(d => d.Id == dutyId, cancellationToken)
            ?? throw new NotFoundException("Shift duty not found.");

        var now = DateTimeOffset.UtcNow;
        if (duty.PrimaryUserId != actingUserId)
        {
            if (!isSupervisorOrAdmin)
            {
                throw new ForbiddenException("Only the assigned primary engineer or a Shift Supervisor may accept this handover.");
            }

            var (hasGlobalAccess, permittedSiteIds) = await ResolveUserSiteScopeAsync(actingUserId, now, cancellationToken);
            if (!hasGlobalAccess && !permittedSiteIds.Contains(duty.Shift.SiteId))
            {
                throw new ForbiddenException("You do not have site clearance to accept handovers for this site.");
            }
        }

        duty.HandoverStatus = HandoverStatus.Accepted;
        duty.AcceptedAt = now;

        auditService.Stage(
            actingUserId,
            "shift.handover_accepted",
            "ShiftDuty",
            duty.Id.ToString(),
            new
            {
                duty.ShiftId,
                dutyType = duty.DutyType.ToString(),
                duty.AssetGroupName,
                duty.PrimaryUserId,
                duty.AcceptedAt,
                note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim()
            });

        await dbContext.SaveChangesAsync(cancellationToken);

        var allLiveShifts = await dbContext.Shifts
            .Include(s => s.Site)
            .Include(s => s.ShiftDuties)
                .ThenInclude(d => d.PrimaryUser)
                    .ThenInclude(u => u.UserRoles)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        var (isUncovered, uncoveredReason) = ShiftEvaluationHelper.EvaluateUncovered(duty, now);
        var (hasConflict, conflictDetails) = ShiftEvaluationHelper.EvaluatePrimaryConflict(duty, duty.Shift, allLiveShifts);

        return new ShiftDutyDto(
            Id: duty.Id,
            ShiftId: duty.ShiftId,
            DutyType: duty.DutyType,
            AssetGroupName: duty.AssetGroupName,
            PrimaryUserId: duty.PrimaryUserId,
            PrimaryUserName: duty.PrimaryUser.FullName,
            PrimaryUserEmail: duty.PrimaryUser.Email,
            PrimaryUserActive: duty.PrimaryUser.IsActive,
            BackupUserId: duty.BackupUserId,
            BackupUserName: duty.BackupUser?.FullName,
            BackupUserEmail: duty.BackupUser?.Email,
            HandoverStatus: duty.HandoverStatus,
            AcceptedAt: duty.AcceptedAt,
            IsUncovered: isUncovered,
            UncoveredReason: uncoveredReason,
            HasPrimaryConflict: hasConflict,
            ConflictDetails: conflictDetails);
    }

    public async Task<SupervisorOverviewDto> GetSupervisorOverviewAsync(
        Guid userId,
        Guid? siteId,
        Guid? shiftId,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var staleThresholdMinutes = Math.Max(1, _operationsOptions.StaleSourceThresholdMinutes);
        var (hasGlobalAccess, permittedSiteIds) = await ResolveUserSiteScopeAsync(userId, now, cancellationToken);

        if (siteId.HasValue && !hasGlobalAccess && !permittedSiteIds.Contains(siteId.Value))
        {
            throw new ForbiddenException("You do not have access to the requested site.");
        }

        var allShifts = await dbContext.Shifts
            .Include(s => s.Site)
            .Include(s => s.ShiftDuties)
                .ThenInclude(d => d.PrimaryUser)
                    .ThenInclude(u => u.UserRoles)
            .Include(s => s.ShiftDuties)
                .ThenInclude(d => d.BackupUser)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        List<Shift> targetShifts;
        if (shiftId.HasValue)
        {
            targetShifts = allShifts.Where(s => s.Id == shiftId.Value).ToList();
            if (!hasGlobalAccess && targetShifts.Any(s => !permittedSiteIds.Contains(s.SiteId)))
            {
                throw new ForbiddenException("You do not have access to the requested shift's site.");
            }
        }
        else
        {
            var siteFiltered = allShifts.AsEnumerable();
            if (!hasGlobalAccess)
            {
                siteFiltered = siteFiltered.Where(s => permittedSiteIds.Contains(s.SiteId));
            }
            if (siteId.HasValue)
            {
                siteFiltered = siteFiltered.Where(s => s.SiteId == siteId.Value);
            }

            var siteFilteredList = siteFiltered.ToList();
            var activeShifts = siteFilteredList.Where(s => s.Status == ShiftStatus.Active).ToList();
            targetShifts = activeShifts.Count > 0
                ? activeShifts
                : siteFilteredList.Where(s => s.Status == ShiftStatus.Scheduled).OrderBy(s => s.StartTime).Take(3).ToList();
        }

        var coverageItems = new List<SupervisorCoverageItemDto>();
        foreach (var shift in targetShifts)
        {
            foreach (var duty in shift.ShiftDuties.OrderBy(d => d.DutyType).ThenBy(d => d.AssetGroupName))
            {
                var (isUncovered, uncoveredReason) = ShiftEvaluationHelper.EvaluateUncovered(duty, now);
                var (hasConflict, conflictDetails) = ShiftEvaluationHelper.EvaluatePrimaryConflict(duty, shift, allShifts);

                coverageItems.Add(new SupervisorCoverageItemDto(
                    DutyId: duty.Id,
                    ShiftId: shift.Id,
                    ShiftName: shift.Name,
                    SiteName: shift.Site.Name,
                    DutyType: duty.DutyType,
                    AssetGroupName: duty.AssetGroupName,
                    PrimaryUserId: duty.PrimaryUserId,
                    PrimaryUserName: duty.PrimaryUser.FullName,
                    PrimaryUserActive: duty.PrimaryUser.IsActive,
                    BackupUserId: duty.BackupUserId,
                    BackupUserName: duty.BackupUser?.FullName,
                    HandoverStatus: duty.HandoverStatus,
                    AcceptedAt: duty.AcceptedAt,
                    IsUncovered: isUncovered,
                    UncoveredReason: uncoveredReason,
                    HasPrimaryConflict: hasConflict,
                    ConflictDetails: conflictDetails));
            }
        }

        var incidentsQuery = dbContext.Incidents
            .Include(i => i.Site)
            .Include(i => i.Asset)
            .Include(i => i.AssignedUser)
            .Where(i => i.Status != IncidentStatus.Resolved && i.Status != IncidentStatus.Closed)
            .AsNoTracking();

        if (!hasGlobalAccess)
        {
            incidentsQuery = incidentsQuery.Where(i => permittedSiteIds.Contains(i.SiteId));
        }

        if (siteId.HasValue)
        {
            incidentsQuery = incidentsQuery.Where(i => i.SiteId == siteId.Value);
        }

        var openIncidents = await incidentsQuery.ToListAsync(cancellationToken);
        var mappedOpen = openIncidents.Select(i => MapIncidentDto(i, now)).ToList();

        var criticalAwaitingAck = mappedOpen.Count(i =>
            i.Severity == IncidentSeverity.Critical &&
            i.Status == IncidentStatus.Open &&
            i.AcknowledgedAt is null);

        var overdueCases = mappedOpen.Count(i => i.IsOverdueAck);

        var criticalAndOverdueAlerts = mappedOpen
            .Where(i => i.Severity == IncidentSeverity.Critical || i.IsOverdueAck)
            .OrderBy(i => ShiftEvaluationHelper.SeverityRank(i.Severity))
            .ThenByDescending(i => i.IsOverdueAck)
            .ThenByDescending(i => i.CreatedAt)
            .ToList();

        var assetsQuery = dbContext.Assets
            .Include(a => a.Site)
            .Where(a => a.Site.IsActive)
            .AsNoTracking();

        if (!hasGlobalAccess)
        {
            assetsQuery = assetsQuery.Where(a => permittedSiteIds.Contains(a.SiteId));
        }

        if (siteId.HasValue)
        {
            assetsQuery = assetsQuery.Where(a => a.SiteId == siteId.Value);
        }

        var activeAssets = await assetsQuery.OrderBy(a => a.Site.Name).ThenBy(a => a.Name).ToListAsync(cancellationToken);

        var unhealthySources = new List<UnhealthyAssetDto>();
        foreach (var asset in activeAssets)
        {
            double? minutesSinceValid = asset.LastValidDataAt.HasValue
                ? Math.Round((now - asset.LastValidDataAt.Value).TotalMinutes, 1)
                : null;

            var isStale = asset.LastValidDataAt.HasValue &&
                          (now - asset.LastValidDataAt.Value).TotalMinutes > staleThresholdMinutes;

            if (asset.Status != AssetStatus.Online || isStale)
            {
                unhealthySources.Add(new UnhealthyAssetDto(
                    AssetId: asset.Id,
                    SiteId: asset.SiteId,
                    SiteName: asset.Site.Name,
                    AssetType: asset.AssetType,
                    Name: asset.Name,
                    SourceIdentifier: asset.SourceIdentifier,
                    Status: asset.Status,
                    LastHeartbeat: asset.LastHeartbeat,
                    LastValidDataAt: asset.LastValidDataAt,
                    IsStale: isStale,
                    MinutesSinceValidData: minutesSinceValid,
                    OwnerName: asset.OwnerName,
                    SupportContact: asset.SupportContact));
            }
        }

        var kpis = new SupervisorKpisDto(
            ActiveDuties: coverageItems.Count,
            UncoveredDuties: coverageItems.Count(c => c.IsUncovered),
            CriticalAwaitingAck: criticalAwaitingAck,
            OverdueCases: overdueCases,
            UnhealthyOrStaleSources: unhealthySources.Count);

        return new SupervisorOverviewDto(
            EvaluatedAtUtc: now,
            StaleThresholdMinutes: staleThresholdMinutes,
            Kpis: kpis,
            CriticalAndOverdueAlerts: criticalAndOverdueAlerts,
            CoverageSummary: coverageItems,
            UnhealthySources: unhealthySources);
    }

    private Task<(bool HasGlobalAccess, HashSet<Guid> PermittedSiteIds)> ResolveUserSiteScopeAsync(
        Guid userId,
        DateTimeOffset now,
        CancellationToken cancellationToken) =>
        UserAccessHelper.ResolveOperationalSiteScopeAsync(dbContext, userId, now, cancellationToken);

    private async Task EnsureIncidentMutationPermittedAsync(
        Incident incident,
        Guid actingUserId,
        DateTimeOffset now,
        bool allowAssignedUser,
        CancellationToken cancellationToken)
    {
        var (hasGlobalAccess, permittedSiteIds) = await ResolveUserSiteScopeAsync(actingUserId, now, cancellationToken);
        if (hasGlobalAccess || permittedSiteIds.Contains(incident.SiteId))
        {
            return;
        }

        if (allowAssignedUser && incident.AssignedUserId == actingUserId)
        {
            return;
        }

        throw new ForbiddenException("You do not have site clearance to modify this incident.");
    }

    private async Task<Guid?> ResolveInitialOwnerAsync(
        Guid siteId,
        AssetType? assetType,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        var dutyType = assetType.HasValue ? ShiftEvaluationHelper.MapAssetTypeToDutyType(assetType.Value) : null;

        var activeSiteDuties = await dbContext.ShiftDuties
            .Include(d => d.Shift)
            .Include(d => d.PrimaryUser)
            .Where(d =>
                d.Shift.Status == ShiftStatus.Active &&
                d.Shift.SiteId == siteId &&
                d.PrimaryUser.IsActive)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        var siteDuty = activeSiteDuties.FirstOrDefault(d =>
            !dutyType.HasValue || d.DutyType == dutyType.Value);

        if (siteDuty is not null)
        {
            return siteDuty.PrimaryUserId;
        }

        return await FindActiveSupervisorIdAsync(siteId, now, cancellationToken);
    }

    private async Task<Guid?> FindActiveSupervisorIdAsync(
        Guid siteId,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        var supervisorGrants = await dbContext.UserRoles
            .Include(ur => ur.Role)
            .Include(ur => ur.User)
            .Where(ur =>
                ur.User.IsActive &&
                ur.Role.Name == RoleName.ShiftSupervisor)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        var activeGrants = supervisorGrants
            .Where(ur => UserAccessHelper.IsGrantActive(ur, now))
            .ToList();

        var siteMatch = activeGrants.FirstOrDefault(g => g.SiteId == siteId)
            ?? activeGrants.FirstOrDefault(g => g.SiteId is null);

        return siteMatch?.UserId;
    }

    private async Task<Incident?> LoadIncidentWithEventsAsync(
        Guid incidentId,
        CancellationToken cancellationToken)
    {
        return await dbContext.Incidents
            .Include(i => i.Site)
            .Include(i => i.Asset)
            .Include(i => i.AssignedUser)
            .Include(i => i.Events)
                .ThenInclude(e => e.ActorUser)
            .FirstOrDefaultAsync(i => i.Id == incidentId, cancellationToken);
    }

    private static IncidentDto MapIncidentDto(Incident i, DateTimeOffset now)
    {
        var isOverdueAck = i.AcknowledgedAt is null &&
                           i.Status != IncidentStatus.Resolved &&
                           i.Status != IncidentStatus.Closed &&
                           i.AckDueAt.HasValue &&
                           i.AckDueAt.Value < now;

        double? ackMinutes = i.AcknowledgedAt.HasValue
            ? Math.Round(Math.Max(0, (i.AcknowledgedAt.Value - i.CreatedAt).TotalMinutes), 1)
            : null;

        double? resolutionMinutes = i.ResolvedAt.HasValue
            ? Math.Round(Math.Max(0, (i.ResolvedAt.Value - i.CreatedAt).TotalMinutes), 1)
            : null;

        return new IncidentDto(
            Id: i.Id,
            SiteId: i.SiteId,
            SiteName: i.Site.Name,
            AssetId: i.AssetId,
            AssetName: i.Asset?.Name,
            AssetSourceIdentifier: i.Asset?.SourceIdentifier,
            Title: i.Title,
            Severity: i.Severity,
            Status: i.Status,
            AssignedUserId: i.AssignedUserId,
            AssignedUserName: i.AssignedUser?.FullName,
            AckDueAt: i.AckDueAt,
            AcknowledgedAt: i.AcknowledgedAt,
            ResolvedAt: i.ResolvedAt,
            NextAction: i.NextAction,
            CreatedAt: i.CreatedAt,
            IsOverdueAck: isOverdueAck,
            AckDurationMinutes: ackMinutes,
            ResolutionDurationMinutes: resolutionMinutes);
    }

    private static IncidentDetailDto MapIncidentDetailDto(Incident i, DateTimeOffset now)
    {
        var summary = MapIncidentDto(i, now);
        var events = i.Events
            .OrderBy(e => e.CreatedAt)
            .Select(e => new IncidentEventDto(
                Id: e.Id,
                IncidentId: e.IncidentId,
                ActorUserId: e.ActorUserId,
                ActorUserName: e.ActorUser?.FullName ?? "System",
                EventType: e.EventType,
                Message: e.Message,
                EvidenceRef: e.EvidenceRef,
                CreatedAt: e.CreatedAt))
            .ToList();

        return new IncidentDetailDto(summary, events);
    }

    private static int DefaultAckMinutes(IncidentSeverity severity) => severity switch
    {
        IncidentSeverity.Critical => 15,
        IncidentSeverity.High => 30,
        IncidentSeverity.Medium => 60,
        IncidentSeverity.Low => 240,
        _ => 60
    };
}

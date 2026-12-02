using BuddyCommand.Api.Data;
using BuddyCommand.Api.DTOs.Shifts;
using BuddyCommand.Api.Exceptions;
using BuddyCommand.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace BuddyCommand.Api.Services;

public class ShiftsService(
    AppDbContext dbContext,
    IAuditService auditService) : IShiftsService
{
    private static readonly HashSet<RoleName> OperationalDutyRoles =
    [
        RoleName.PlatformAdmin,
        RoleName.ShiftSupervisor,
        RoleName.CctvEngineer,
        RoleName.FleetEngineer,
        RoleName.DashboardEngineer,
        RoleName.IntegrationSupport
    ];

    public async Task<IReadOnlyList<ShiftSummaryDto>> GetShiftsAsync(
        Guid userId,
        Guid? siteId,
        ShiftStatus? status,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var (hasGlobal, permittedSiteIds) = await UserAccessHelper.ResolveOperationalSiteScopeAsync(
            dbContext, userId, now, cancellationToken);

        if (siteId.HasValue && !hasGlobal && !permittedSiteIds.Contains(siteId.Value))
        {
            throw new ForbiddenException("You do not have access to the requested site.");
        }

        var allLiveShifts = await dbContext.Shifts
            .Include(s => s.Site)
            .Include(s => s.ShiftDuties)
                .ThenInclude(d => d.PrimaryUser)
                    .ThenInclude(u => u.UserRoles)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        var filtered = allLiveShifts.AsEnumerable();
        if (!hasGlobal)
        {
            filtered = filtered.Where(s => permittedSiteIds.Contains(s.SiteId));
        }
        if (siteId.HasValue)
        {
            filtered = filtered.Where(s => s.SiteId == siteId.Value);
        }
        if (status.HasValue)
        {
            filtered = filtered.Where(s => s.Status == status.Value);
        }

        return filtered
            .OrderByDescending(s => s.Status == ShiftStatus.Active)
            .ThenBy(s => s.StartTime)
            .Select(s => BuildShiftSummary(s, allLiveShifts, now))
            .ToList();
    }

    public async Task<ShiftSummaryDto> CreateShiftAsync(
        CreateShiftRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
        {
            throw new ValidationException("Shift name is required.");
        }

        var startUtc = request.StartTime.ToUniversalTime();
        var endUtc = request.EndTime.ToUniversalTime();
        if (endUtc <= startUtc)
        {
            throw new ValidationException("Shift end time must be strictly after start time.");
        }

        await EnsureSiteAccessAsync(actingUserId, request.SiteId, cancellationToken);

        var site = await dbContext.Sites
            .FirstOrDefaultAsync(s => s.Id == request.SiteId, cancellationToken)
            ?? throw new NotFoundException("Target site was not found.");

        var trimmedName = request.Name.Trim();
        var duplicate = await dbContext.Shifts.AnyAsync(
            s => s.SiteId == request.SiteId && s.Name.ToLower() == trimmedName.ToLower() && s.StartTime == startUtc,
            cancellationToken);
        if (duplicate)
        {
            throw new ConflictException($"A shift named '{trimmedName}' at that start time already exists for '{site.Name}'.");
        }

        var shift = new Shift
        {
            Id = Guid.NewGuid(),
            SiteId = request.SiteId,
            Name = trimmedName,
            StartTime = startUtc,
            EndTime = endUtc,
            Status = request.Status,
            CreatedAt = DateTimeOffset.UtcNow
        };

        dbContext.Shifts.Add(shift);
        auditService.Stage(
            actingUserId,
            "roster.shift_created",
            "Shift",
            shift.Id.ToString(),
            new
            {
                shift.SiteId,
                shift.Name,
                shift.StartTime,
                shift.EndTime,
                status = shift.Status.ToString()
            });

        await dbContext.SaveChangesAsync(cancellationToken);

        shift.Site = site;
        return BuildShiftSummary(shift, [shift], DateTimeOffset.UtcNow);
    }

    public async Task<ShiftSummaryDto> UpdateShiftAsync(
        Guid shiftId,
        UpdateShiftRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        var shift = await dbContext.Shifts
            .Include(s => s.Site)
            .Include(s => s.ShiftDuties)
                .ThenInclude(d => d.PrimaryUser)
                    .ThenInclude(u => u.UserRoles)
            .FirstOrDefaultAsync(s => s.Id == shiftId, cancellationToken)
            ?? throw new NotFoundException("Shift not found.");

        await EnsureSiteAccessAsync(actingUserId, shift.SiteId, cancellationToken);

        var nextName = string.IsNullOrWhiteSpace(request.Name) ? shift.Name : request.Name.Trim();
        var nextStart = (request.StartTime ?? shift.StartTime).ToUniversalTime();
        var nextEnd = (request.EndTime ?? shift.EndTime).ToUniversalTime();

        if (nextEnd <= nextStart)
        {
            throw new ValidationException("Shift end time must be strictly after start time.");
        }

        var duplicate = await dbContext.Shifts.AnyAsync(
            s => s.Id != shiftId &&
                 s.SiteId == shift.SiteId &&
                 s.Name.ToLower() == nextName.ToLower() &&
                 s.StartTime == nextStart,
            cancellationToken);
        if (duplicate)
        {
            throw new ConflictException($"Another shift named '{nextName}' already exists at that start time for '{shift.Site.Name}'.");
        }

        shift.Name = nextName;
        shift.StartTime = nextStart;
        shift.EndTime = nextEnd;
        if (request.Status.HasValue)
        {
            shift.Status = request.Status.Value;
        }

        auditService.Stage(
            actingUserId,
            "roster.shift_updated",
            "Shift",
            shift.Id.ToString(),
            new { shift.Name, shift.StartTime, shift.EndTime, status = shift.Status.ToString() });

        await dbContext.SaveChangesAsync(cancellationToken);

        var allShifts = await dbContext.Shifts
            .Include(s => s.ShiftDuties)
                .ThenInclude(d => d.PrimaryUser)
                    .ThenInclude(u => u.UserRoles)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        return BuildShiftSummary(shift, allShifts, DateTimeOffset.UtcNow);
    }

    public async Task<ShiftSummaryDto> CopyShiftAsync(
        Guid sourceShiftId,
        CopyShiftRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
        {
            throw new ValidationException("New shift name is required.");
        }

        var startUtc = request.StartTime.ToUniversalTime();
        var endUtc = request.EndTime.ToUniversalTime();
        if (endUtc <= startUtc)
        {
            throw new ValidationException("Shift end time must be strictly after start time.");
        }

        var source = await dbContext.Shifts
            .Include(s => s.ShiftDuties)
            .FirstOrDefaultAsync(s => s.Id == sourceShiftId, cancellationToken)
            ?? throw new NotFoundException("Source shift was not found.");

        var targetSiteId = request.TargetSiteId ?? source.SiteId;
        var (hasGlobal, permittedSiteIds) = await UserAccessHelper.ResolveOperationalSiteScopeAsync(
            dbContext, actingUserId, DateTimeOffset.UtcNow, cancellationToken);
        if (!hasGlobal && (!permittedSiteIds.Contains(source.SiteId) || !permittedSiteIds.Contains(targetSiteId)))
        {
            throw new ForbiddenException("You do not have site clearance to copy this shift.");
        }

        var site = await dbContext.Sites.FirstOrDefaultAsync(s => s.Id == targetSiteId, cancellationToken)
            ?? throw new NotFoundException("Target site was not found.");

        var trimmedName = request.Name.Trim();
        var duplicate = await dbContext.Shifts.AnyAsync(
            s => s.SiteId == targetSiteId && s.Name.ToLower() == trimmedName.ToLower() && s.StartTime == startUtc,
            cancellationToken);
        if (duplicate)
        {
            throw new ConflictException($"A shift named '{trimmedName}' at that start time already exists for '{site.Name}'.");
        }

        var newShift = new Shift
        {
            Id = Guid.NewGuid(),
            SiteId = targetSiteId,
            Name = trimmedName,
            StartTime = startUtc,
            EndTime = endUtc,
            Status = request.Status,
            CreatedAt = DateTimeOffset.UtcNow
        };

        foreach (var sourceDuty in source.ShiftDuties)
        {
            newShift.ShiftDuties.Add(new ShiftDuty
            {
                Id = Guid.NewGuid(),
                ShiftId = newShift.Id,
                DutyType = sourceDuty.DutyType,
                AssetGroupName = sourceDuty.AssetGroupName,
                PrimaryUserId = sourceDuty.PrimaryUserId,
                BackupUserId = sourceDuty.BackupUserId,
                HandoverStatus = HandoverStatus.Pending,
                AcceptedAt = null
            });
        }

        dbContext.Shifts.Add(newShift);
        auditService.Stage(
            actingUserId,
            "roster.shift_copied",
            "Shift",
            newShift.Id.ToString(),
            new
            {
                sourceShiftId,
                newShift.Name,
                newShift.SiteId,
                copiedDutyCount = newShift.ShiftDuties.Count
            });

        await dbContext.SaveChangesAsync(cancellationToken);

        var loaded = await dbContext.Shifts
            .Include(s => s.Site)
            .Include(s => s.ShiftDuties)
                .ThenInclude(d => d.PrimaryUser)
                    .ThenInclude(u => u.UserRoles)
            .AsNoTracking()
            .FirstAsync(s => s.Id == newShift.Id, cancellationToken);

        var allShifts = await dbContext.Shifts
            .Include(s => s.ShiftDuties)
                .ThenInclude(d => d.PrimaryUser)
                    .ThenInclude(u => u.UserRoles)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        return BuildShiftSummary(loaded, allShifts, DateTimeOffset.UtcNow);
    }

    public async Task<IReadOnlyList<ShiftDutyDto>> GetShiftDutiesAsync(
        Guid shiftId,
        Guid userId,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;

        var shiftSiteId = await dbContext.Shifts
            .Where(s => s.Id == shiftId)
            .Select(s => (Guid?)s.SiteId)
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("Shift not found.");

        await EnsureSiteAccessAsync(userId, shiftSiteId, cancellationToken);

        var allLiveShifts = await dbContext.Shifts
            .Include(s => s.Site)
            .Include(s => s.ShiftDuties)
                .ThenInclude(d => d.PrimaryUser)
                    .ThenInclude(u => u.UserRoles)
            .Include(s => s.ShiftDuties)
                .ThenInclude(d => d.BackupUser)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        var targetShift = allLiveShifts.First(s => s.Id == shiftId);

        return targetShift.ShiftDuties
            .OrderBy(d => d.DutyType)
            .ThenBy(d => d.AssetGroupName)
            .Select(d => MapDutyDto(d, targetShift, allLiveShifts, now))
            .ToList();
    }

    public async Task<ShiftDutyDto> AddDutyAsync(
        Guid shiftId,
        CreateShiftDutyRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.AssetGroupName))
        {
            throw new ValidationException("Asset group name is required.");
        }

        if (request.BackupUserId.HasValue && request.BackupUserId.Value == request.PrimaryUserId)
        {
            throw new ValidationException("Backup engineer cannot be the same user as the primary engineer.");
        }

        var shift = await dbContext.Shifts.FirstOrDefaultAsync(s => s.Id == shiftId, cancellationToken)
            ?? throw new NotFoundException("Shift not found.");

        await EnsureSiteAccessAsync(actingUserId, shift.SiteId, cancellationToken);

        var primaryUser = await dbContext.Users.FirstOrDefaultAsync(u => u.Id == request.PrimaryUserId, cancellationToken)
            ?? throw new NotFoundException("Primary engineer not found.");
        if (!primaryUser.IsActive)
        {
            throw new ValidationException($"Primary engineer '{primaryUser.FullName}' is deactivated.");
        }

        if (request.BackupUserId.HasValue)
        {
            var backupUser = await dbContext.Users.FirstOrDefaultAsync(u => u.Id == request.BackupUserId.Value, cancellationToken)
                ?? throw new NotFoundException("Backup engineer not found.");
            if (!backupUser.IsActive)
            {
                throw new ValidationException($"Backup engineer '{backupUser.FullName}' is deactivated.");
            }
        }

        var now = DateTimeOffset.UtcNow;
        var duty = new ShiftDuty
        {
            Id = Guid.NewGuid(),
            ShiftId = shift.Id,
            DutyType = request.DutyType,
            AssetGroupName = request.AssetGroupName.Trim(),
            PrimaryUserId = request.PrimaryUserId,
            BackupUserId = request.BackupUserId,
            HandoverStatus = request.HandoverStatus,
            AcceptedAt = request.HandoverStatus == HandoverStatus.Accepted ? now : null
        };

        dbContext.ShiftDuties.Add(duty);
        auditService.Stage(
            actingUserId,
            "roster.duty_assigned",
            "ShiftDuty",
            duty.Id.ToString(),
            new
            {
                duty.ShiftId,
                dutyType = duty.DutyType.ToString(),
                duty.AssetGroupName,
                duty.PrimaryUserId,
                duty.BackupUserId
            });

        await dbContext.SaveChangesAsync(cancellationToken);

        return await LoadSingleDutyDtoAsync(duty.Id, cancellationToken);
    }

    public async Task<ShiftDutyDto> UpdateDutyAsync(
        Guid dutyId,
        UpdateShiftDutyRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        var duty = await dbContext.ShiftDuties
            .Include(d => d.Shift)
            .FirstOrDefaultAsync(d => d.Id == dutyId, cancellationToken)
            ?? throw new NotFoundException("Shift duty not found.");

        await EnsureSiteAccessAsync(actingUserId, duty.Shift.SiteId, cancellationToken);

        var nextPrimary = request.PrimaryUserId ?? duty.PrimaryUserId;
        var nextBackup = request.ClearBackupUser
            ? null
            : request.BackupUserId ?? duty.BackupUserId;

        if (nextBackup.HasValue && nextBackup.Value == nextPrimary)
        {
            throw new ValidationException("Backup engineer cannot be the same user as the primary engineer.");
        }

        if (request.PrimaryUserId.HasValue)
        {
            var primary = await dbContext.Users.FirstOrDefaultAsync(u => u.Id == nextPrimary, cancellationToken)
                ?? throw new NotFoundException("Primary engineer not found.");
            if (!primary.IsActive)
            {
                throw new ValidationException($"Primary engineer '{primary.FullName}' is deactivated.");
            }
            duty.PrimaryUserId = nextPrimary;
        }

        if (request.ClearBackupUser)
        {
            duty.BackupUserId = null;
        }
        else if (request.BackupUserId.HasValue)
        {
            var backup = await dbContext.Users.FirstOrDefaultAsync(u => u.Id == nextBackup!.Value, cancellationToken)
                ?? throw new NotFoundException("Backup engineer not found.");
            if (!backup.IsActive)
            {
                throw new ValidationException($"Backup engineer '{backup.FullName}' is deactivated.");
            }
            duty.BackupUserId = nextBackup;
        }

        if (request.DutyType.HasValue)
        {
            duty.DutyType = request.DutyType.Value;
        }

        if (!string.IsNullOrWhiteSpace(request.AssetGroupName))
        {
            duty.AssetGroupName = request.AssetGroupName.Trim();
        }

        if (request.HandoverStatus.HasValue)
        {
            duty.HandoverStatus = request.HandoverStatus.Value;
            duty.AcceptedAt = request.HandoverStatus.Value == HandoverStatus.Accepted
                ? DateTimeOffset.UtcNow
                : null;
        }

        auditService.Stage(
            actingUserId,
            "roster.duty_updated",
            "ShiftDuty",
            duty.Id.ToString(),
            new
            {
                duty.ShiftId,
                dutyType = duty.DutyType.ToString(),
                duty.AssetGroupName,
                duty.PrimaryUserId,
                duty.BackupUserId,
                handoverStatus = duty.HandoverStatus.ToString()
            });

        await dbContext.SaveChangesAsync(cancellationToken);

        return await LoadSingleDutyDtoAsync(duty.Id, cancellationToken);
    }

    public async Task<TransferDutyResponse> TransferDutyAsync(
        Guid dutyId,
        TransferDutyRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        var duty = await dbContext.ShiftDuties
            .Include(d => d.Shift)
            .FirstOrDefaultAsync(d => d.Id == dutyId, cancellationToken)
            ?? throw new NotFoundException("Shift duty not found.");

        await EnsureSiteAccessAsync(actingUserId, duty.Shift.SiteId, cancellationToken);

        if (request.TargetUserId == duty.PrimaryUserId)
        {
            throw new ValidationException("Target engineer is already the primary owner of this duty.");
        }

        var targetUser = await dbContext.Users
            .FirstOrDefaultAsync(u => u.Id == request.TargetUserId, cancellationToken)
            ?? throw new NotFoundException("Target engineer not found.");

        if (!targetUser.IsActive)
        {
            throw new ValidationException($"Target engineer '{targetUser.FullName}' is deactivated.");
        }

        var now = DateTimeOffset.UtcNow;
        var previousPrimaryId = duty.PrimaryUserId;

        duty.PrimaryUserId = targetUser.Id;
        if (duty.BackupUserId == targetUser.Id)
        {
            duty.BackupUserId = null;
        }
        duty.HandoverStatus = HandoverStatus.Accepted;
        duty.AcceptedAt = now;

        // Reassign open incidents linked to the outgoing engineer within this duty's asset types at this shift's site.
        var matchingAssetTypes = ShiftEvaluationHelper.MapDutyToAssetTypes(duty.DutyType);
        var openIncidents = await dbContext.Incidents
            .Include(i => i.Asset)
            .Where(i =>
                i.SiteId == duty.Shift.SiteId &&
                i.AssignedUserId == previousPrimaryId &&
                i.Status != IncidentStatus.Resolved &&
                i.Status != IncidentStatus.Closed)
            .ToListAsync(cancellationToken);

        var reassignedCount = 0;
        foreach (var incident in openIncidents)
        {
            if (incident.Asset is not null && matchingAssetTypes.Contains(incident.Asset.AssetType))
            {
                incident.AssignedUserId = targetUser.Id;
                reassignedCount++;
            }
        }

        auditService.Stage(
            actingUserId,
            "roster.duty_transferred",
            "ShiftDuty",
            duty.Id.ToString(),
            new
            {
                shiftId = duty.ShiftId,
                dutyType = duty.DutyType.ToString(),
                duty.AssetGroupName,
                previousPrimaryUserId = previousPrimaryId,
                newPrimaryUserId = targetUser.Id,
                reassignedIncidentCount = reassignedCount,
                reason = string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim()
            });

        await dbContext.SaveChangesAsync(cancellationToken);

        var updatedDto = await LoadSingleDutyDtoAsync(duty.Id, cancellationToken);
        return new TransferDutyResponse(updatedDto, previousPrimaryId, targetUser.Id, reassignedCount);
    }

    public async Task<IReadOnlyList<EligibleEngineerDto>> GetEligibleEngineersAsync(
        Guid userId,
        Guid? siteId,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var (hasCallerGlobal, callerPermittedSiteIds) = await UserAccessHelper.ResolveOperationalSiteScopeAsync(
            dbContext, userId, now, cancellationToken);

        if (siteId.HasValue && !hasCallerGlobal && !callerPermittedSiteIds.Contains(siteId.Value))
        {
            throw new ForbiddenException("You do not have access to the requested site.");
        }

        var users = await dbContext.Users
            .Where(u => u.IsActive)
            .Include(u => u.UserRoles)
                .ThenInclude(ur => ur.Role)
            .Include(u => u.UserRoles)
                .ThenInclude(ur => ur.Site)
            .AsNoTracking()
            .OrderBy(u => u.FullName)
            .ToListAsync(cancellationToken);

        var result = new List<EligibleEngineerDto>();

        foreach (var user in users)
        {
            var activeOperationalGrants = user.UserRoles
                .Where(ur => UserAccessHelper.IsGrantActive(ur, now) && OperationalDutyRoles.Contains(ur.Role.Name))
                .ToList();

            if (activeOperationalGrants.Count == 0)
            {
                continue;
            }

            var hasGlobal = activeOperationalGrants.Any(g => g.SiteId is null);
            if (siteId.HasValue && !hasGlobal && activeOperationalGrants.All(g => g.SiteId != siteId.Value))
            {
                continue;
            }
            if (!siteId.HasValue && !hasCallerGlobal && !hasGlobal &&
                !activeOperationalGrants.Any(g => g.SiteId.HasValue && callerPermittedSiteIds.Contains(g.SiteId.Value)))
            {
                continue;
            }

            var roles = activeOperationalGrants
                .Select(g => g.Role.Name.ToString())
                .Distinct(StringComparer.Ordinal)
                .OrderBy(r => r, StringComparer.Ordinal)
                .ToList();

            var siteNames = activeOperationalGrants
                .Where(g => g.Site is not null)
                .Select(g => g.Site!.Name)
                .Distinct(StringComparer.Ordinal)
                .OrderBy(n => n, StringComparer.Ordinal)
                .ToList();

            result.Add(new EligibleEngineerDto(
                Id: user.Id,
                FullName: user.FullName,
                Email: user.Email,
                Roles: roles,
                SiteNames: siteNames,
                HasGlobalSiteAccess: hasGlobal));
        }

        return result;
    }

    public async Task<MyShiftDto> GetMyShiftAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var user = await dbContext.Users
            .Include(u => u.UserRoles)
                .ThenInclude(ur => ur.Role)
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == userId, cancellationToken)
            ?? throw new NotFoundException("User account not found.");

        // Resolve active shift where user holds primary duty first; fall back to next scheduled shift.
        var candidateShift = await dbContext.Shifts
            .Include(s => s.Site)
            .Include(s => s.ShiftDuties)
                .ThenInclude(d => d.PrimaryUser)
                    .ThenInclude(u => u.UserRoles)
            .Include(s => s.ShiftDuties)
                .ThenInclude(d => d.BackupUser)
            .Where(s =>
                (s.Status == ShiftStatus.Active || (s.Status == ShiftStatus.Scheduled && s.EndTime >= now)) &&
                s.ShiftDuties.Any(d => d.PrimaryUserId == userId))
            .OrderByDescending(s => s.Status == ShiftStatus.Active)
            .ThenBy(s => s.StartTime)
            .AsNoTracking()
            .FirstOrDefaultAsync(cancellationToken);

        return await BuildMyShiftDtoAsync(user, candidateShift, now, cancellationToken);
    }

    public async Task<MyShiftDto> PreviewShiftForUserAsync(
        Guid shiftId,
        Guid targetUserId,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;

        var shift = await dbContext.Shifts
            .Include(s => s.Site)
            .Include(s => s.ShiftDuties)
                .ThenInclude(d => d.PrimaryUser)
                    .ThenInclude(u => u.UserRoles)
            .Include(s => s.ShiftDuties)
                .ThenInclude(d => d.BackupUser)
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == shiftId, cancellationToken)
            ?? throw new NotFoundException("Shift not found.");

        await EnsureSiteAccessAsync(actingUserId, shift.SiteId, cancellationToken);

        var user = await dbContext.Users
            .Include(u => u.UserRoles)
                .ThenInclude(ur => ur.Role)
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == targetUserId, cancellationToken)
            ?? throw new NotFoundException("Target engineer not found.");

        return await BuildMyShiftDtoAsync(user, shift, now, cancellationToken);
    }

    private async Task<MyShiftDto> BuildMyShiftDtoAsync(
        User targetUser,
        Shift? shift,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        if (shift is null)
        {
            return new MyShiftDto(
                HasActiveShift: false,
                TargetUserId: targetUser.Id,
                TargetUserName: targetUser.FullName,
                TargetUserEmail: targetUser.Email,
                Shift: null,
                UrgentIncidents: [],
                DutyGroups: []);
        }

        var assignedDuties = shift.ShiftDuties
            .Where(d => d.PrimaryUserId == targetUser.Id)
            .OrderBy(d => d.DutyType)
            .ThenBy(d => d.AssetGroupName)
            .ToList();

        if (assignedDuties.Count == 0)
        {
            var summaryOnly = BuildShiftSummary(shift, [shift], now);
            return new MyShiftDto(
                HasActiveShift: false,
                TargetUserId: targetUser.Id,
                TargetUserName: targetUser.FullName,
                TargetUserEmail: targetUser.Email,
                Shift: summaryOnly,
                UrgentIncidents: [],
                DutyGroups: []);
        }

        var activeSites = await dbContext.Sites
            .Where(s => s.IsActive)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        var activeUserGrants = targetUser.UserRoles
            .Where(ur => UserAccessHelper.IsGrantActive(ur, now))
            .ToList();

        var (_, permittedSiteIds) = UserAccessHelper.ComputePermittedSites(activeUserGrants, activeSites);

        // Include the shift's site plus the engineer's explicitly permitted sites for fleet/multi-site scope.
        var scopedSiteIds = permittedSiteIds
            .Append(shift.SiteId)
            .Distinct()
            .ToList();

        var neededAssetTypes = assignedDuties
            .SelectMany(d => ShiftEvaluationHelper.MapDutyToAssetTypes(d.DutyType))
            .Distinct()
            .ToList();

        var scopedAssets = await dbContext.Assets
            .Include(a => a.Site)
            .Where(a => scopedSiteIds.Contains(a.SiteId) && neededAssetTypes.Contains(a.AssetType))
            .OrderBy(a => a.AssetType)
            .ThenBy(a => a.Name)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        var hasFleetDuty = assignedDuties.Any(d => d.DutyType == DutyType.Fleet);
        var scopedTrips = hasFleetDuty
            ? await dbContext.VehiclesTrips
                .Include(t => t.Site)
                .Where(t => scopedSiteIds.Contains(t.SiteId))
                .OrderBy(t => t.VehicleNumber)
                .AsNoTracking()
                .ToListAsync(cancellationToken)
            : [];

        var scopedAssetIds = scopedAssets.Select(a => a.Id).ToHashSet();

        var openIncidents = await dbContext.Incidents
            .Include(i => i.Site)
            .Include(i => i.Asset)
            .Include(i => i.AssignedUser)
            .Where(i =>
                i.Status != IncidentStatus.Resolved &&
                i.Status != IncidentStatus.Closed &&
                (i.AssignedUserId == targetUser.Id ||
                 (i.AssetId.HasValue && scopedAssetIds.Contains(i.AssetId.Value))))
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        var urgentIncidents = openIncidents
            .OrderBy(i => ShiftEvaluationHelper.SeverityRank(i.Severity))
            .ThenBy(i => i.AcknowledgedAt is not null)
            .ThenByDescending(i => i.CreatedAt)
            .Select(i => new UrgentIncidentDto(
                Id: i.Id,
                SiteId: i.SiteId,
                SiteName: i.Site.Name,
                AssetId: i.AssetId,
                AssetName: i.Asset?.Name,
                Title: i.Title,
                Severity: i.Severity,
                Status: i.Status,
                AssignedUserId: i.AssignedUserId,
                AssignedUserName: i.AssignedUser?.FullName,
                AckDueAt: i.AckDueAt,
                AcknowledgedAt: i.AcknowledgedAt,
                NextAction: i.NextAction,
                CreatedAt: i.CreatedAt))
            .ToList();

        var dutyGroups = assignedDuties.Select(duty =>
        {
            var types = ShiftEvaluationHelper.MapDutyToAssetTypes(duty.DutyType);
            var matchingAssets = scopedAssets
                .Where(a => types.Contains(a.AssetType))
                .Select(a => new ScopedAssetDto(
                    Id: a.Id,
                    SiteId: a.SiteId,
                    SiteName: a.Site.Name,
                    AssetType: a.AssetType,
                    Name: a.Name,
                    SourceIdentifier: a.SourceIdentifier,
                    Status: a.Status,
                    OwnerName: a.OwnerName,
                    SupportContact: a.SupportContact,
                    LastHeartbeat: a.LastHeartbeat,
                    LastValidDataAt: a.LastValidDataAt))
                .ToList();

            var matchingTrips = duty.DutyType == DutyType.Fleet
                ? scopedTrips.Select(t => new ScopedTripDto(
                    Id: t.Id,
                    AssetId: t.AssetId,
                    VehicleNumber: t.VehicleNumber,
                    TrackerId: t.TrackerId,
                    TripReference: t.TripReference,
                    SiteId: t.SiteId,
                    SiteName: t.Site.Name,
                    LastLat: t.LastLat,
                    LastLng: t.LastLng,
                    LastGpsAt: t.LastGpsAt,
                    LoadStatus: t.LoadStatus,
                    Eta: t.Eta,
                    DwellMinutes: t.DwellMinutes)).ToList()
                : [];

            var healthyCount = matchingAssets.Count(a => a.Status == AssetStatus.Online);
            var attentionCount = matchingAssets.Count - healthyCount;

            return new MyShiftDutyGroupDto(
                DutyId: duty.Id,
                DutyType: duty.DutyType,
                AssetGroupName: duty.AssetGroupName,
                HandoverStatus: duty.HandoverStatus,
                AcceptedAt: duty.AcceptedAt,
                BackupUserName: duty.BackupUser?.FullName,
                AssetCount: matchingAssets.Count,
                HealthyAssetCount: healthyCount,
                AttentionAssetCount: attentionCount,
                Assets: matchingAssets,
                Trips: matchingTrips);
        }).ToList();

        var shiftSummary = BuildShiftSummary(shift, [shift], now);

        return new MyShiftDto(
            HasActiveShift: true,
            TargetUserId: targetUser.Id,
            TargetUserName: targetUser.FullName,
            TargetUserEmail: targetUser.Email,
            Shift: shiftSummary,
            UrgentIncidents: urgentIncidents,
            DutyGroups: dutyGroups);
    }

    private async Task<ShiftDutyDto> LoadSingleDutyDtoAsync(Guid dutyId, CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        var allLiveShifts = await dbContext.Shifts
            .Include(s => s.Site)
            .Include(s => s.ShiftDuties)
                .ThenInclude(d => d.PrimaryUser)
                    .ThenInclude(u => u.UserRoles)
            .Include(s => s.ShiftDuties)
                .ThenInclude(d => d.BackupUser)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        foreach (var shift in allLiveShifts)
        {
            var duty = shift.ShiftDuties.FirstOrDefault(d => d.Id == dutyId);
            if (duty is not null)
            {
                return MapDutyDto(duty, shift, allLiveShifts, now);
            }
        }

        throw new NotFoundException("Shift duty not found.");
    }

    private static ShiftSummaryDto BuildShiftSummary(
        Shift shift,
        IReadOnlyList<Shift> allShifts,
        DateTimeOffset now)
    {
        var uncoveredCount = 0;
        var conflictCount = 0;

        foreach (var duty in shift.ShiftDuties)
        {
            var (isUncovered, _) = ShiftEvaluationHelper.EvaluateUncovered(duty, now);
            if (isUncovered)
            {
                uncoveredCount++;
            }

            var (hasConflict, _) = ShiftEvaluationHelper.EvaluatePrimaryConflict(duty, shift, allShifts);
            if (hasConflict)
            {
                conflictCount++;
            }
        }

        return new ShiftSummaryDto(
            Id: shift.Id,
            SiteId: shift.SiteId,
            SiteName: shift.Site.Name,
            Name: shift.Name,
            StartTime: shift.StartTime,
            EndTime: shift.EndTime,
            Status: shift.Status,
            CreatedAt: shift.CreatedAt,
            DutyCount: shift.ShiftDuties.Count,
            UncoveredDutyCount: uncoveredCount,
            ConflictingPrimaryCount: conflictCount);
    }

    private static ShiftDutyDto MapDutyDto(
        ShiftDuty duty,
        Shift shift,
        IReadOnlyList<Shift> allShifts,
        DateTimeOffset now)
    {
        var (isUncovered, uncoveredReason) = ShiftEvaluationHelper.EvaluateUncovered(duty, now);
        var (hasConflict, conflictDetails) = ShiftEvaluationHelper.EvaluatePrimaryConflict(duty, shift, allShifts);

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

    private async Task EnsureSiteAccessAsync(
        Guid userId,
        Guid siteId,
        CancellationToken cancellationToken)
    {
        var (hasGlobal, permittedSiteIds) = await UserAccessHelper.ResolveOperationalSiteScopeAsync(
            dbContext, userId, DateTimeOffset.UtcNow, cancellationToken);
        if (!hasGlobal && !permittedSiteIds.Contains(siteId))
        {
            throw new ForbiddenException("You do not have site clearance for this shift operation.");
        }
    }
}

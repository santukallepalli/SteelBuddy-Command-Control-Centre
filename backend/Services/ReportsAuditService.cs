using BuddyCommand.Api.Data;
using BuddyCommand.Api.DTOs.Audit;
using BuddyCommand.Api.DTOs.Operations;
using BuddyCommand.Api.Exceptions;
using BuddyCommand.Api.Models;
using BuddyCommand.Api.Options;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace BuddyCommand.Api.Services;

public interface IReportsAuditService
{
    Task<OperationsReportResponseDto> GetOperationsReportAsync(
        Guid userId,
        Guid? siteId,
        CancellationToken cancellationToken = default);

    Task<PagedAuditLogsResponseDto> GetAuditLogsAsync(
        Guid userId,
        string? action,
        string? resourceType,
        string? search,
        DateTimeOffset? fromUtc,
        DateTimeOffset? toUtc,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default);
}

public class ReportsAuditService(
    AppDbContext dbContext,
    IOptions<OperationsOptions> operationsOptionsAccessor) : IReportsAuditService
{
    private readonly OperationsOptions _operationsOptions = operationsOptionsAccessor.Value;

    public async Task<OperationsReportResponseDto> GetOperationsReportAsync(
        Guid userId,
        Guid? siteId,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var threshold = _operationsOptions.StaleSourceThresholdMinutes;
        var (hasGlobal, permittedSiteIds) =
            await UserAccessHelper.ResolveOperationalSiteScopeAsync(dbContext, userId, now, cancellationToken);

        if (siteId.HasValue && !hasGlobal && !permittedSiteIds.Contains(siteId.Value))
        {
            throw new ForbiddenException("You do not have access to the requested site.");
        }

        var sitesQuery = dbContext.Sites.Where(s => s.IsActive).AsNoTracking();
        if (!hasGlobal)
        {
            sitesQuery = sitesQuery.Where(s => permittedSiteIds.Contains(s.Id));
        }

        var sites = await sitesQuery
            .OrderBy(s => s.Name)
            .Select(s => new OperationsSiteOptionDto(s.Id, s.Name, s.SiteType))
            .ToListAsync(cancellationToken);

        var scopeSiteIds = siteId.HasValue
            ? [siteId.Value]
            : sites.Select(s => s.Id).ToHashSet();

        var scopeLabel = siteId.HasValue
            ? sites.FirstOrDefault(s => s.Id == siteId.Value)?.Name ?? "Selected Site"
            : "All Permitted Sites";

        var activeShifts = await dbContext.Shifts
            .Include(s => s.ShiftDuties)
                .ThenInclude(d => d.PrimaryUser)
                    .ThenInclude(u => u.UserRoles)
            .Where(s => scopeSiteIds.Contains(s.SiteId) && s.Status == ShiftStatus.Active)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        var allDuties = activeShifts.SelectMany(s => s.ShiftDuties).ToList();
        var totalDuties = allDuties.Count;
        var coveredDuties = allDuties.Count(d => !ShiftEvaluationHelper.EvaluateUncovered(d, now).IsUncovered);
        var acceptedHandovers = allDuties.Count(d => d.HandoverStatus == HandoverStatus.Accepted);

        var shiftCoveragePercent = totalDuties > 0
            ? Math.Round(coveredDuties * 100.0 / totalDuties, 1)
            : 0.0;

        var handoverAcceptancePercent = totalDuties > 0
            ? Math.Round(acceptedHandovers * 100.0 / totalDuties, 1)
            : 0.0;

        var incidents = await dbContext.Incidents
            .Where(i => scopeSiteIds.Contains(i.SiteId))
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        var acked = incidents.Where(i => i.AcknowledgedAt.HasValue).ToList();
        double? avgAckMinutes = acked.Count > 0
            ? Math.Round(acked.Average(i => Math.Max(0.0, (i.AcknowledgedAt!.Value - i.CreatedAt).TotalMinutes)), 1)
            : null;

        var resolved = incidents.Where(i => i.ResolvedAt.HasValue).ToList();
        double? avgResolutionMinutes = resolved.Count > 0
            ? Math.Round(resolved.Average(i => Math.Max(0.0, (i.ResolvedAt!.Value - i.CreatedAt).TotalMinutes)), 1)
            : null;

        var openIncidents = incidents.Count(i =>
            i.Status != IncidentStatus.Resolved && i.Status != IncidentStatus.Closed);

        var overdueIncidents = incidents.Count(i =>
            i.Status != IncidentStatus.Resolved &&
            i.Status != IncidentStatus.Closed &&
            i.AcknowledgedAt is null &&
            i.AckDueAt.HasValue &&
            i.AckDueAt.Value < now);

        var assets = await dbContext.Assets
            .Where(a => scopeSiteIds.Contains(a.SiteId))
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        var totalSources = assets.Count;
        var onlineSources = assets.Count(a => a.Status == AssetStatus.Online);
        var staleSources = assets.Count(a =>
            UserAccessHelper.EvaluateFreshness(
                a.LastValidDataAt ?? a.LastHeartbeat, now, threshold, treatMissingAsStale: true).IsStale);

        var sourceUptimePercent = totalSources > 0
            ? Math.Round(onlineSources * 100.0 / totalSources, 1)
            : 0.0;

        var kpis = new OperationsReportKpisDto(
            ActiveShifts: activeShifts.Count,
            TotalDutiesInScope: totalDuties,
            CoveredDuties: coveredDuties,
            ShiftCoveragePercent: shiftCoveragePercent,
            AcceptedHandovers: acceptedHandovers,
            HandoverAcceptancePercent: handoverAcceptancePercent,
            AvgAckMinutes: avgAckMinutes,
            AvgResolutionMinutes: avgResolutionMinutes,
            TotalIncidents: incidents.Count,
            OpenIncidents: openIncidents,
            OverdueIncidents: overdueIncidents,
            TotalSources: totalSources,
            OnlineSources: onlineSources,
            SourceUptimePercent: sourceUptimePercent,
            StaleSources: staleSources);

        return new OperationsReportResponseDto(
            EvaluatedAtUtc: now,
            StaleThresholdMinutes: threshold,
            SiteId: siteId,
            SiteScopeLabel: scopeLabel,
            Sites: sites,
            Kpis: kpis);
    }

    public async Task<PagedAuditLogsResponseDto> GetAuditLogsAsync(
        Guid userId,
        string? action,
        string? resourceType,
        string? search,
        DateTimeOffset? fromUtc,
        DateTimeOffset? toUtc,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var (hasGlobal, permittedSiteIds) =
            await UserAccessHelper.ResolveOperationalSiteScopeAsync(dbContext, userId, now, cancellationToken);

        var safePage = Math.Max(1, page);
        var safePageSize = Math.Clamp(pageSize, 1, 100);

        IQueryable<AuditLog> scopedBase = dbContext.AuditLogs
            .Include(a => a.User)
            .AsNoTracking();

        if (!hasGlobal)
        {
            var siteScopedUserIds = await dbContext.UserRoles
                .Where(ur => ur.SiteId.HasValue && permittedSiteIds.Contains(ur.SiteId.Value))
                .Select(ur => ur.UserId)
                .Distinct()
                .ToListAsync(cancellationToken);

            var allowedUserIds = siteScopedUserIds.Append(userId).ToHashSet();
            var permittedSiteIdStrings = permittedSiteIds.Select(id => id.ToString()).ToList();

            scopedBase = scopedBase.Where(a =>
                (a.ResourceType == "Site" && permittedSiteIdStrings.Contains(a.ResourceId)) ||
                (a.ResourceType == "Asset" && dbContext.Assets.Any(x => permittedSiteIds.Contains(x.SiteId) && x.Id.ToString() == a.ResourceId)) ||
                (a.ResourceType == "Incident" && dbContext.Incidents.Any(x => permittedSiteIds.Contains(x.SiteId) && x.Id.ToString() == a.ResourceId)) ||
                (a.ResourceType == "Shift" && dbContext.Shifts.Any(x => permittedSiteIds.Contains(x.SiteId) && x.Id.ToString() == a.ResourceId)) ||
                (a.ResourceType == "ShiftDuty" && dbContext.ShiftDuties.Any(x => permittedSiteIds.Contains(x.Shift.SiteId) && x.Id.ToString() == a.ResourceId)) ||
                (a.ResourceType == "VehicleTrip" && dbContext.VehiclesTrips.Any(x => permittedSiteIds.Contains(x.SiteId) && x.Id.ToString() == a.ResourceId)) ||
                (a.ResourceType == "WallLayout" && dbContext.WallLayouts.Any(x => permittedSiteIds.Contains(x.SiteId) && x.Id.ToString() == a.ResourceId)) ||
                ((a.ResourceType == "User" || a.ResourceType == "RefreshTokenFamily") &&
                 a.UserId.HasValue &&
                 allowedUserIds.Contains(a.UserId.Value) &&
                 !a.Action.StartsWith("admin.")));
        }

        var distinctActions = await scopedBase
            .Select(a => a.Action)
            .Distinct()
            .OrderBy(a => a)
            .ToListAsync(cancellationToken);

        var distinctResourceTypes = await scopedBase
            .Select(a => a.ResourceType)
            .Distinct()
            .OrderBy(r => r)
            .ToListAsync(cancellationToken);

        var query = scopedBase;

        if (!string.IsNullOrWhiteSpace(action))
        {
            var act = action.Trim();
            query = query.Where(a => a.Action == act);
        }

        if (!string.IsNullOrWhiteSpace(resourceType))
        {
            var rt = resourceType.Trim();
            query = query.Where(a => a.ResourceType == rt);
        }

        if (fromUtc.HasValue)
        {
            var normalizedFromUtc = fromUtc.Value.ToUniversalTime();
            query = query.Where(a => a.CreatedAt >= normalizedFromUtc);
        }

        if (toUtc.HasValue)
        {
            var normalizedToUtc = toUtc.Value.ToUniversalTime();
            query = query.Where(a => a.CreatedAt <= normalizedToUtc);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = $"%{search.Trim()}%";
            query = query.Where(a =>
                EF.Functions.ILike(a.Action, term) ||
                EF.Functions.ILike(a.ResourceType, term) ||
                EF.Functions.ILike(a.ResourceId, term) ||
                EF.Functions.ILike(a.DetailsJson, term) ||
                (a.User != null && (
                    EF.Functions.ILike(a.User.FullName, term) ||
                    EF.Functions.ILike(a.User.Email, term))));
        }

        var totalCount = await query.CountAsync(cancellationToken);
        var totalPages = Math.Max(1, (int)Math.Ceiling(totalCount / (double)safePageSize));
        var boundedPage = Math.Min(safePage, totalPages);

        var rows = await query
            .OrderByDescending(a => a.CreatedAt)
            .Skip((boundedPage - 1) * safePageSize)
            .Take(safePageSize)
            .ToListAsync(cancellationToken);

        var items = rows.Select(a => new AuditLogItemDto(
            Id: a.Id,
            UserId: a.UserId,
            ActorName: a.User?.FullName ?? "System",
            ActorEmail: a.User?.Email,
            Action: a.Action,
            ResourceType: a.ResourceType,
            ResourceId: a.ResourceId,
            DetailsJson: a.DetailsJson,
            CreatedAt: a.CreatedAt)).ToList();

        return new PagedAuditLogsResponseDto(
            Page: boundedPage,
            PageSize: safePageSize,
            TotalCount: totalCount,
            TotalPages: totalPages,
            Filters: new AuditLogFilterOptionsDto(distinctActions, distinctResourceTypes),
            Items: items);
    }
}

using BuddyCommand.Api.Data;
using BuddyCommand.Api.DTOs.Health;
using BuddyCommand.Api.DTOs.Operations;
using BuddyCommand.Api.Exceptions;
using BuddyCommand.Api.Models;
using BuddyCommand.Api.Options;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace BuddyCommand.Api.Services;

public interface IHealthService
{
    Task<HealthSourcesResponseDto> GetSourcesHealthAsync(
        Guid userId,
        Guid? siteId,
        AssetStatus? status,
        bool staleOnly,
        string? search,
        CancellationToken cancellationToken = default);

    Task<RetrySourceHealthResultDto> RetrySourceAsync(
        Guid assetId,
        RetrySourceHealthRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default);
}

public class HealthService(
    AppDbContext dbContext,
    IAuditService auditService,
    IOptions<OperationsOptions> operationsOptionsAccessor) : IHealthService
{
    private readonly OperationsOptions _operationsOptions = operationsOptionsAccessor.Value;

    public async Task<HealthSourcesResponseDto> GetSourcesHealthAsync(
        Guid userId,
        Guid? siteId,
        AssetStatus? status,
        bool staleOnly,
        string? search,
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
        var assetsQuery = dbContext.Assets
            .Include(a => a.Site)
            .Where(a => a.Site.IsActive)
            .AsNoTracking();

        if (!hasGlobal)
        {
            sitesQuery = sitesQuery.Where(s => permittedSiteIds.Contains(s.Id));
            assetsQuery = assetsQuery.Where(a => permittedSiteIds.Contains(a.SiteId));
        }

        if (siteId.HasValue)
        {
            assetsQuery = assetsQuery.Where(a => a.SiteId == siteId.Value);
        }

        var sites = await sitesQuery
            .OrderBy(s => s.Name)
            .Select(s => new OperationsSiteOptionDto(s.Id, s.Name, s.SiteType))
            .ToListAsync(cancellationToken);

        var assets = await assetsQuery
            .OrderBy(a => a.Site.Name)
            .ThenBy(a => a.AssetType)
            .ThenBy(a => a.Name)
            .ToListAsync(cancellationToken);

        var mappedAll = assets
            .Select(a => MapSourceDto(a, now, threshold))
            .ToList();

        var summary = new HealthSummaryDto(
            TotalSources: mappedAll.Count,
            OnlineSources: mappedAll.Count(s => s.Status == AssetStatus.Online),
            DegradedOrOfflineSources: mappedAll.Count(s => s.Status != AssetStatus.Online),
            StaleSources: mappedAll.Count(s => s.IsStale));

        IEnumerable<IntegrationSourceHealthDto> filtered = mappedAll;

        if (status.HasValue)
        {
            filtered = filtered.Where(s => s.Status == status.Value);
        }

        if (staleOnly)
        {
            filtered = filtered.Where(s => s.IsStale);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            filtered = filtered.Where(s =>
                s.Name.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                s.SourceIdentifier.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                s.OwnerName.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                s.SiteName.Contains(term, StringComparison.OrdinalIgnoreCase));
        }

        return new HealthSourcesResponseDto(
            EvaluatedAtUtc: now,
            StaleThresholdMinutes: threshold,
            Sites: sites,
            Summary: summary,
            Sources: filtered.ToList());
    }

    public async Task<RetrySourceHealthResultDto> RetrySourceAsync(
        Guid assetId,
        RetrySourceHealthRequest request,
        Guid actingUserId,
        CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var threshold = _operationsOptions.StaleSourceThresholdMinutes;
        var (hasGlobal, permittedSiteIds) =
            await UserAccessHelper.ResolveOperationalSiteScopeAsync(dbContext, actingUserId, now, cancellationToken);

        var asset = await dbContext.Assets
            .Include(a => a.Site)
            .FirstOrDefaultAsync(a => a.Id == assetId, cancellationToken)
            ?? throw new NotFoundException("Integration source asset not found.");

        if (!hasGlobal && !permittedSiteIds.Contains(asset.SiteId))
        {
            throw new ForbiddenException("You do not have permission to test or retry sources for this site.");
        }

        var actor = await dbContext.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == actingUserId, cancellationToken);

        var previousStatus = asset.Status;
        asset.LastHeartbeat = now;
        asset.LastValidDataAt = now;
        asset.Status = AssetStatus.Online;

        var actorName = actor?.FullName ?? "Operator";
        var actorEmail = actor?.Email ?? actingUserId.ToString();

        auditService.Stage(
            actingUserId,
            "integration.source_retried",
            "Asset",
            asset.Id.ToString(),
            new
            {
                asset.SiteId,
                asset.SourceIdentifier,
                assetType = asset.AssetType.ToString(),
                previousStatus = previousStatus.ToString(),
                newStatus = asset.Status.ToString(),
                retriedByName = actorName,
                retriedByEmail = actorEmail,
                note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim(),
                retriedAt = now
            });

        await dbContext.SaveChangesAsync(cancellationToken);

        return new RetrySourceHealthResultDto(
            Source: MapSourceDto(asset, DateTimeOffset.UtcNow, threshold),
            RetriedByName: actorName,
            RetriedByEmail: actorEmail,
            RetriedAtUtc: now);
    }

    private static IntegrationSourceHealthDto MapSourceDto(
        Asset asset,
        DateTimeOffset now,
        int thresholdMinutes)
    {
        var (hbAge, _) = UserAccessHelper.EvaluateFreshness(
            asset.LastHeartbeat, now, thresholdMinutes, treatMissingAsStale: true);
        var (dataAge, isStale) = UserAccessHelper.EvaluateFreshness(
            asset.LastValidDataAt ?? asset.LastHeartbeat, now, thresholdMinutes, treatMissingAsStale: true);

        return new IntegrationSourceHealthDto(
            Id: asset.Id,
            SiteId: asset.SiteId,
            SiteName: asset.Site.Name,
            AssetType: asset.AssetType,
            Name: asset.Name,
            SourceIdentifier: asset.SourceIdentifier,
            Status: asset.Status,
            LastHeartbeat: asset.LastHeartbeat,
            LastValidDataAt: asset.LastValidDataAt,
            HeartbeatAgeMinutes: hbAge,
            DataAgeMinutes: dataAge,
            IsStale: isStale,
            OwnerName: asset.OwnerName,
            SupportContact: asset.SupportContact);
    }
}

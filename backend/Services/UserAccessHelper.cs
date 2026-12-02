using System.Security.Claims;
using BuddyCommand.Api.Data;
using BuddyCommand.Api.Exceptions;
using BuddyCommand.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace BuddyCommand.Api.Services;

public static class UserAccessHelper
{
    public static bool IsGrantActive(UserRole grant, DateTimeOffset asOfUtc)
    {
        return grant.EffectiveFrom <= asOfUtc
            && (grant.EffectiveTo is null || grant.EffectiveTo >= asOfUtc);
    }

    public static List<string> ExtractActiveRoleNames(IEnumerable<UserRole> grants, DateTimeOffset asOfUtc)
    {
        return grants
            .Where(g => IsGrantActive(g, asOfUtc))
            .Select(g => g.Role.Name.ToString())
            .Distinct(StringComparer.Ordinal)
            .OrderBy(r => r, StringComparer.Ordinal)
            .ToList();
    }

    public static (bool HasGlobalSiteAccess, List<Guid> PermittedSiteIds) ComputePermittedSites(
        IEnumerable<UserRole> activeGrants,
        IEnumerable<Site> activeSites)
    {
        var grantList = activeGrants.ToList();
        var hasGlobalSiteAccess = grantList.Any(g => g.SiteId is null);

        if (hasGlobalSiteAccess)
        {
            return (true, activeSites.Select(s => s.Id).Distinct().ToList());
        }

        var activeSiteIdSet = activeSites.Select(s => s.Id).ToHashSet();
        var permitted = grantList
            .Where(g => g.SiteId.HasValue && activeSiteIdSet.Contains(g.SiteId.Value))
            .Select(g => g.SiteId!.Value)
            .Distinct()
            .ToList();

        return (false, permitted);
    }

    /// <summary>
    /// Resolves whether a user has global active-site access or a bounded set of site IDs
    /// combining active role grants and active/scheduled primary shift duty assignments.
    /// </summary>
    public static async Task<(bool HasGlobalAccess, HashSet<Guid> PermittedSiteIds)> ResolveOperationalSiteScopeAsync(
        AppDbContext dbContext,
        Guid userId,
        DateTimeOffset asOfUtc,
        CancellationToken cancellationToken = default)
    {
        var grants = await dbContext.UserRoles
            .Include(ur => ur.Role)
            .Where(ur => ur.UserId == userId)
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        var activeGrants = grants.Where(g => IsGrantActive(g, asOfUtc)).ToList();
        var hasGlobal = activeGrants.Any(g =>
            g.SiteId is null || g.Role.Name == RoleName.PlatformAdmin);

        if (hasGlobal)
        {
            return (true, []);
        }

        var siteIds = activeGrants
            .Where(g => g.SiteId.HasValue)
            .Select(g => g.SiteId!.Value)
            .ToHashSet();

        var dutySiteIds = await dbContext.ShiftDuties
            .Include(d => d.Shift)
            .Where(d =>
                d.PrimaryUserId == userId &&
                (d.Shift.Status == ShiftStatus.Active || d.Shift.Status == ShiftStatus.Scheduled))
            .Select(d => d.Shift.SiteId)
            .ToListAsync(cancellationToken);

        foreach (var siteId in dutySiteIds)
        {
            siteIds.Add(siteId);
        }

        return (false, siteIds);
    }

    public static (double? AgeMinutes, bool IsStale) EvaluateFreshness(
        DateTimeOffset? timestamp,
        DateTimeOffset nowUtc,
        int thresholdMinutes,
        bool treatMissingAsStale = false)
    {
        if (!timestamp.HasValue)
        {
            return (null, treatMissingAsStale);
        }

        var rawMinutes = (nowUtc - timestamp.Value).TotalMinutes;
        var rounded = Math.Round(Math.Max(0, rawMinutes), 1);
        return (rounded, rawMinutes > thresholdMinutes);
    }

    public static Guid GetRequiredUserId(ClaimsPrincipal user)
    {
        var raw = user.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!Guid.TryParse(raw, out var userId))
        {
            throw new UnauthorizedAppException("Valid user identity claim is missing.");
        }
        return userId;
    }
}

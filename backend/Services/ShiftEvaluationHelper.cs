using BuddyCommand.Api.Models;

namespace BuddyCommand.Api.Services;

public static class ShiftEvaluationHelper
{
    public static (bool IsUncovered, string? Reason) EvaluateUncovered(ShiftDuty duty, DateTimeOffset now)
    {
        if (!duty.PrimaryUser.IsActive)
        {
            return (true, $"Primary engineer '{duty.PrimaryUser.FullName}' is deactivated.");
        }

        var hasActiveRoleGrant = duty.PrimaryUser.UserRoles.Any(ur => UserAccessHelper.IsGrantActive(ur, now));
        if (!hasActiveRoleGrant)
        {
            return (true, $"Primary engineer '{duty.PrimaryUser.FullName}' has no active role grants.");
        }

        return (false, null);
    }

    public static (bool HasConflict, string? Details) EvaluatePrimaryConflict(
        ShiftDuty duty,
        Shift currentShift,
        IReadOnlyList<Shift> allShifts)
    {
        if (currentShift.Status is ShiftStatus.Completed or ShiftStatus.Cancelled)
        {
            return (false, null);
        }

        var overlappingShifts = allShifts
            .Where(other =>
                other.Id != currentShift.Id &&
                other.Status is ShiftStatus.Active or ShiftStatus.Scheduled &&
                other.StartTime < currentShift.EndTime &&
                currentShift.StartTime < other.EndTime &&
                other.ShiftDuties.Any(od => od.PrimaryUserId == duty.PrimaryUserId))
            .Select(other => $"{other.Name} ({other.Site?.Name ?? "Site"})")
            .Distinct()
            .ToList();

        if (overlappingShifts.Count == 0)
        {
            return (false, null);
        }

        return (
            true,
            $"{duty.PrimaryUser.FullName} is also primary on overlapping shift(s): {string.Join(", ", overlappingShifts)}."
        );
    }

    public static IReadOnlyList<AssetType> MapDutyToAssetTypes(DutyType dutyType) => dutyType switch
    {
        DutyType.CCTV => [AssetType.CCTV_Channel, AssetType.Recorder],
        DutyType.Fleet => [AssetType.Vehicle],
        DutyType.Dashboard => [AssetType.Dashboard_Report],
        _ => []
    };

    public static DutyType? MapAssetTypeToDutyType(AssetType assetType) => assetType switch
    {
        AssetType.CCTV_Channel or AssetType.Recorder => DutyType.CCTV,
        AssetType.Vehicle => DutyType.Fleet,
        AssetType.Dashboard_Report => DutyType.Dashboard,
        _ => null
    };

    public static int SeverityRank(IncidentSeverity severity) => severity switch
    {
        IncidentSeverity.Critical => 0,
        IncidentSeverity.High => 1,
        IncidentSeverity.Medium => 2,
        IncidentSeverity.Low => 3,
        _ => 4
    };
}

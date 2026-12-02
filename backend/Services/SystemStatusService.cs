using BuddyCommand.Api.Data;
using BuddyCommand.Api.DTOs;
using BuddyCommand.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace BuddyCommand.Api.Services;

public class SystemStatusService(AppDbContext dbContext) : ISystemStatusService
{
    public async Task<SystemStatusDto> GetSystemStatusAsync(CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(dbContext.Database.GetConnectionString()))
        {
            throw new InvalidOperationException("Database connection string 'DefaultConnection' is not configured.");
        }

        string? databaseVersion = null;
        await dbContext.Database.OpenConnectionAsync(cancellationToken);
        try
        {
            var connection = dbContext.Database.GetDbConnection();
            await using var cmd = connection.CreateCommand();
            cmd.CommandText = "SELECT version();";
            var scalar = await cmd.ExecuteScalarAsync(cancellationToken);
            databaseVersion = scalar?.ToString();
        }
        finally
        {
            await dbContext.Database.CloseConnectionAsync();
        }

        var sitesCount = await dbContext.Sites.CountAsync(cancellationToken);
        var usersCount = await dbContext.Users.CountAsync(cancellationToken);
        var rolesCount = await dbContext.Roles.CountAsync(cancellationToken);
        var shiftsCount = await dbContext.Shifts.CountAsync(cancellationToken);
        var assetsCount = await dbContext.Assets.CountAsync(cancellationToken);
        var vehiclesTripsCount = await dbContext.VehiclesTrips.CountAsync(cancellationToken);
        var activeAlertsCount = await dbContext.Incidents.CountAsync(
            i => i.Status != IncidentStatus.Resolved && i.Status != IncidentStatus.Closed,
            cancellationToken);
        var totalIncidentsCount = await dbContext.Incidents.CountAsync(cancellationToken);
        var wallLayoutsCount = await dbContext.WallLayouts.CountAsync(cancellationToken);
        var auditLogsCount = await dbContext.AuditLogs.CountAsync(cancellationToken);

        return new SystemStatusDto(
            ApiStatus: "Connected",
            DatabaseStatus: "Connected",
            DatabaseVersion: databaseVersion,
            CheckedAt: DateTimeOffset.UtcNow,
            Counts: new SystemCountsDto(
                Sites: sitesCount,
                Users: usersCount,
                Roles: rolesCount,
                Shifts: shiftsCount,
                Assets: assetsCount,
                VehiclesTrips: vehiclesTripsCount,
                ActiveAlerts: activeAlertsCount,
                TotalIncidents: totalIncidentsCount,
                WallLayouts: wallLayoutsCount,
                AuditLogs: auditLogsCount));
    }
}

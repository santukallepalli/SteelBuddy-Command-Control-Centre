using System.Data.Common;
using BuddyCommand.Api.DTOs;
using BuddyCommand.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Npgsql;

namespace BuddyCommand.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class SystemController(
    ISystemStatusService systemStatusService,
    IWebHostEnvironment environment,
    ILogger<SystemController> logger) : ControllerBase
{
    [HttpGet("status")]
    [ProducesResponseType(typeof(SystemStatusDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(DatabaseUnreachableDto), StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> GetStatus(CancellationToken cancellationToken)
    {
        try
        {
            var status = await systemStatusService.GetSystemStatusAsync(cancellationToken);
            return Ok(status);
        }
        catch (Exception ex) when (IsClientCancellation(ex, cancellationToken))
        {
            throw new OperationCanceledException("Client closed the request before completion.", ex, cancellationToken);
        }
        catch (Exception ex) when (ex is NpgsqlException or DbException or TimeoutException or InvalidOperationException)
        {
            logger.LogError(ex, "PostgreSQL health check failed.");
            return StatusCode(
                StatusCodes.Status503ServiceUnavailable,
                new DatabaseUnreachableDto(
                    Status: "Database Unreachable",
                    Error: environment.IsDevelopment()
                        ? (ex.InnerException?.Message ?? ex.Message)
                        : "Database connectivity check failed.",
                    CheckedAt: DateTimeOffset.UtcNow));
        }
    }

    private static bool IsClientCancellation(Exception ex, CancellationToken cancellationToken)
    {
        if (!cancellationToken.IsCancellationRequested)
        {
            return false;
        }

        return ex is OperationCanceledException
            || ex.InnerException is OperationCanceledException
            || (ex is PostgresException pgEx && pgEx.SqlState == "57014");
    }
}

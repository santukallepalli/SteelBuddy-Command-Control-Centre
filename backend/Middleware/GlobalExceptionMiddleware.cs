using System.Text.Json;
using BuddyCommand.Api.DTOs;
using BuddyCommand.Api.Exceptions;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace BuddyCommand.Api.Middleware;

public class GlobalExceptionMiddleware(
    RequestDelegate next,
    ILogger<GlobalExceptionMiddleware> logger,
    IHostEnvironment environment)
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await next(context);
        }
        catch (OperationCanceledException) when (context.RequestAborted.IsCancellationRequested)
        {
            logger.LogDebug(
                "Request {Method} {Path} was cancelled by the client.",
                context.Request.Method,
                context.Request.Path);

            if (!context.Response.HasStarted)
            {
                context.Response.StatusCode = StatusCodes.Status499ClientClosedRequest;
            }
        }
        catch (ApiException ex)
        {
            logger.LogWarning(
                "API error {StatusCode} while processing {Method} {Path}: {Message}",
                ex.StatusCode,
                context.Request.Method,
                context.Request.Path,
                ex.Message);

            await WriteJsonErrorAsync(context, ex.StatusCode, ex.Message, ex.Details);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            logger.LogWarning(ex, "Unique constraint conflict on {Method} {Path}", context.Request.Method, context.Request.Path);
            await WriteJsonErrorAsync(
                context,
                StatusCodes.Status409Conflict,
                "A record with the same unique key already exists.",
                null);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Unhandled exception while processing {Method} {Path}", context.Request.Method, context.Request.Path);

            await WriteJsonErrorAsync(
                context,
                StatusCodes.Status500InternalServerError,
                "An unexpected server error occurred.",
                environment.IsDevelopment() ? ex.Message : null);
        }
    }

    private static async Task WriteJsonErrorAsync(
        HttpContext context,
        int statusCode,
        string error,
        string? details)
    {
        if (context.Response.HasStarted)
        {
            return;
        }

        context.Response.Clear();
        context.Response.StatusCode = statusCode;
        context.Response.ContentType = "application/json";

        var response = new ApiErrorResponse(
            Error: error,
            Details: details,
            Timestamp: DateTimeOffset.UtcNow);

        await context.Response.WriteAsync(JsonSerializer.Serialize(response, JsonOptions));
    }
}

using System.Text.Json;
using BuddyCommand.Api.Data;
using BuddyCommand.Api.Models;

namespace BuddyCommand.Api.Services;

public interface IAuditService
{
    void Stage(Guid? userId, string action, string resourceType, string resourceId, object? details = null);
    Task LogAsync(Guid? userId, string action, string resourceType, string resourceId, object? details = null, CancellationToken cancellationToken = default);
}

public class AuditService(AppDbContext dbContext) : IAuditService
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    public void Stage(Guid? userId, string action, string resourceType, string resourceId, object? details = null)
    {
        var detailsJson = details is null ? "{}" : JsonSerializer.Serialize(details, JsonOptions);

        dbContext.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Action = action,
            ResourceType = resourceType,
            ResourceId = resourceId,
            DetailsJson = detailsJson,
            CreatedAt = DateTimeOffset.UtcNow
        });
    }

    public async Task LogAsync(
        Guid? userId,
        string action,
        string resourceType,
        string resourceId,
        object? details = null,
        CancellationToken cancellationToken = default)
    {
        Stage(userId, action, resourceType, resourceId, details);
        await dbContext.SaveChangesAsync(cancellationToken);
    }
}

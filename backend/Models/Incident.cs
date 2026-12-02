namespace BuddyCommand.Api.Models;

public class Incident
{
    public Guid Id { get; set; }
    public Guid SiteId { get; set; }
    public Guid? AssetId { get; set; }
    public string Title { get; set; } = string.Empty;
    public IncidentSeverity Severity { get; set; }
    public IncidentStatus Status { get; set; }
    public Guid? AssignedUserId { get; set; }
    public DateTimeOffset? AckDueAt { get; set; }
    public DateTimeOffset? AcknowledgedAt { get; set; }
    public DateTimeOffset? ResolvedAt { get; set; }
    public string? NextAction { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public Site Site { get; set; } = null!;
    public Asset? Asset { get; set; }
    public User? AssignedUser { get; set; }
    public ICollection<IncidentEvent> Events { get; set; } = [];
}

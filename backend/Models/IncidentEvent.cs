namespace BuddyCommand.Api.Models;

public class IncidentEvent
{
    public Guid Id { get; set; }
    public Guid IncidentId { get; set; }
    public Guid? ActorUserId { get; set; }
    public IncidentEventType EventType { get; set; }
    public string Message { get; set; } = string.Empty;
    public string? EvidenceRef { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public Incident Incident { get; set; } = null!;
    public User? ActorUser { get; set; }
}

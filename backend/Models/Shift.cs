namespace BuddyCommand.Api.Models;

public class Shift
{
    public Guid Id { get; set; }
    public Guid SiteId { get; set; }
    public string Name { get; set; } = string.Empty;
    public DateTimeOffset StartTime { get; set; }
    public DateTimeOffset EndTime { get; set; }
    public ShiftStatus Status { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public Site Site { get; set; } = null!;
    public ICollection<ShiftDuty> ShiftDuties { get; set; } = [];
}

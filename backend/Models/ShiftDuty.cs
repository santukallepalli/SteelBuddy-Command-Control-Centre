namespace BuddyCommand.Api.Models;

public class ShiftDuty
{
    public Guid Id { get; set; }
    public Guid ShiftId { get; set; }
    public DutyType DutyType { get; set; }
    public string AssetGroupName { get; set; } = string.Empty;
    public Guid PrimaryUserId { get; set; }
    public Guid? BackupUserId { get; set; }
    public HandoverStatus HandoverStatus { get; set; }
    public DateTimeOffset? AcceptedAt { get; set; }

    public Shift Shift { get; set; } = null!;
    public User PrimaryUser { get; set; } = null!;
    public User? BackupUser { get; set; }
}

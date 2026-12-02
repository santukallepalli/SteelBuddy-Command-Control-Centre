using BuddyCommand.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace BuddyCommand.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Site> Sites => Set<Site>();
    public DbSet<User> Users => Set<User>();
    public DbSet<Role> Roles => Set<Role>();
    public DbSet<UserRole> UserRoles => Set<UserRole>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<Asset> Assets => Set<Asset>();
    public DbSet<Shift> Shifts => Set<Shift>();
    public DbSet<ShiftDuty> ShiftDuties => Set<ShiftDuty>();
    public DbSet<VehicleTrip> VehiclesTrips => Set<VehicleTrip>();
    public DbSet<Incident> Incidents => Set<Incident>();
    public DbSet<IncidentEvent> IncidentEvents => Set<IncidentEvent>();
    public DbSet<WallLayout> WallLayouts => Set<WallLayout>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<Site>(entity =>
        {
            entity.ToTable("sites");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.Name).HasColumnName("name").HasMaxLength(200).IsRequired();
            entity.Property(e => e.SiteType).HasColumnName("site_type").HasConversion<string>().HasMaxLength(50).IsRequired();
            entity.Property(e => e.Location).HasColumnName("location").HasMaxLength(300).IsRequired();
            entity.Property(e => e.IsActive).HasColumnName("is_active").HasDefaultValue(true).IsRequired();
            entity.Property(e => e.CreatedAt).HasColumnName("created_at").IsRequired();

            entity.HasIndex(e => e.Name).IsUnique();
        });

        modelBuilder.Entity<User>(entity =>
        {
            entity.ToTable("users");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.FullName).HasColumnName("full_name").HasMaxLength(200).IsRequired();
            entity.Property(e => e.Email).HasColumnName("email").HasMaxLength(256).IsRequired();
            entity.Property(e => e.PasswordHash).HasColumnName("password_hash").HasMaxLength(512).IsRequired();
            entity.Property(e => e.IsActive).HasColumnName("is_active").HasDefaultValue(true).IsRequired();
            entity.Property(e => e.CreatedAt).HasColumnName("created_at").IsRequired();

            entity.HasIndex(e => e.Email).IsUnique();
        });

        modelBuilder.Entity<Role>(entity =>
        {
            entity.ToTable("roles");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.Name).HasColumnName("name").HasConversion<string>().HasMaxLength(50).IsRequired();

            entity.HasIndex(e => e.Name).IsUnique();
        });

        modelBuilder.Entity<UserRole>(entity =>
        {
            entity.ToTable("user_roles");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.UserId).HasColumnName("user_id").IsRequired();
            entity.Property(e => e.RoleId).HasColumnName("role_id").IsRequired();
            entity.Property(e => e.SiteId).HasColumnName("site_id");
            entity.Property(e => e.AssetScope).HasColumnName("asset_scope").HasMaxLength(200);
            entity.Property(e => e.EffectiveFrom).HasColumnName("effective_from").IsRequired();
            entity.Property(e => e.EffectiveTo).HasColumnName("effective_to");

            entity.HasOne(e => e.User)
                .WithMany(u => u.UserRoles)
                .HasForeignKey(e => e.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(e => e.Role)
                .WithMany(r => r.UserRoles)
                .HasForeignKey(e => e.RoleId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(e => e.Site)
                .WithMany(s => s.UserRoles)
                .HasForeignKey(e => e.SiteId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(e => new { e.UserId, e.RoleId, e.SiteId });
        });

        modelBuilder.Entity<RefreshToken>(entity =>
        {
            entity.ToTable("refresh_tokens");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.UserId).HasColumnName("user_id").IsRequired();
            entity.Property(e => e.TokenHash).HasColumnName("token_hash").HasMaxLength(128).IsRequired();
            entity.Property(e => e.FamilyId).HasColumnName("family_id").IsRequired();
            entity.Property(e => e.IssuedAt).HasColumnName("issued_at").IsRequired();
            entity.Property(e => e.ExpiresAt).HasColumnName("expires_at").IsRequired();
            entity.Property(e => e.RevokedAt).HasColumnName("revoked_at");
            entity.Property(e => e.ReplacedById).HasColumnName("replaced_by_id");
            entity.Property(e => e.DeviceLabel).HasColumnName("device_label").HasMaxLength(200);

            entity.HasOne(e => e.User)
                .WithMany(u => u.RefreshTokens)
                .HasForeignKey(e => e.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(e => e.ReplacedBy)
                .WithMany()
                .HasForeignKey(e => e.ReplacedById)
                .OnDelete(DeleteBehavior.SetNull);

            entity.HasIndex(e => e.TokenHash).IsUnique();
            entity.HasIndex(e => e.FamilyId);
            entity.HasIndex(e => e.UserId);
        });

        modelBuilder.Entity<Asset>(entity =>
        {
            entity.ToTable("assets");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.SiteId).HasColumnName("site_id").IsRequired();
            entity.Property(e => e.AssetType).HasColumnName("asset_type").HasConversion<string>().HasMaxLength(50).IsRequired();
            entity.Property(e => e.Name).HasColumnName("name").HasMaxLength(200).IsRequired();
            entity.Property(e => e.SourceIdentifier).HasColumnName("source_identifier").HasMaxLength(200).IsRequired();
            entity.Property(e => e.RtspUrl).HasColumnName("rtsp_url").HasMaxLength(1000);
            entity.Property(e => e.OwnerName).HasColumnName("owner_name").HasMaxLength(200).IsRequired();
            entity.Property(e => e.SupportContact).HasColumnName("support_contact").HasMaxLength(200).IsRequired();
            entity.Property(e => e.Status).HasColumnName("status").HasConversion<string>().HasMaxLength(50).IsRequired();
            entity.Property(e => e.LastHeartbeat).HasColumnName("last_heartbeat");
            entity.Property(e => e.LastValidDataAt).HasColumnName("last_valid_data_at");

            entity.HasOne(e => e.Site)
                .WithMany(s => s.Assets)
                .HasForeignKey(e => e.SiteId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(e => new { e.SiteId, e.SourceIdentifier }).IsUnique();
        });

        modelBuilder.Entity<Shift>(entity =>
        {
            entity.ToTable("shifts");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.SiteId).HasColumnName("site_id").IsRequired();
            entity.Property(e => e.Name).HasColumnName("name").HasMaxLength(150).IsRequired();
            entity.Property(e => e.StartTime).HasColumnName("start_time").IsRequired();
            entity.Property(e => e.EndTime).HasColumnName("end_time").IsRequired();
            entity.Property(e => e.Status).HasColumnName("status").HasConversion<string>().HasMaxLength(50).IsRequired();
            entity.Property(e => e.CreatedAt).HasColumnName("created_at").IsRequired();

            entity.HasOne(e => e.Site)
                .WithMany(s => s.Shifts)
                .HasForeignKey(e => e.SiteId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(e => new { e.SiteId, e.Name, e.StartTime }).IsUnique();
        });

        modelBuilder.Entity<ShiftDuty>(entity =>
        {
            entity.ToTable("shift_duties");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.ShiftId).HasColumnName("shift_id").IsRequired();
            entity.Property(e => e.DutyType).HasColumnName("duty_type").HasConversion<string>().HasMaxLength(50).IsRequired();
            entity.Property(e => e.AssetGroupName).HasColumnName("asset_group_name").HasMaxLength(200).IsRequired();
            entity.Property(e => e.PrimaryUserId).HasColumnName("primary_user_id").IsRequired();
            entity.Property(e => e.BackupUserId).HasColumnName("backup_user_id");
            entity.Property(e => e.HandoverStatus).HasColumnName("handover_status").HasConversion<string>().HasMaxLength(50).IsRequired();
            entity.Property(e => e.AcceptedAt).HasColumnName("accepted_at");

            entity.HasOne(e => e.Shift)
                .WithMany(s => s.ShiftDuties)
                .HasForeignKey(e => e.ShiftId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(e => e.PrimaryUser)
                .WithMany(u => u.PrimaryShiftDuties)
                .HasForeignKey(e => e.PrimaryUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(e => e.BackupUser)
                .WithMany(u => u.BackupShiftDuties)
                .HasForeignKey(e => e.BackupUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(e => e.ShiftId);
        });

        modelBuilder.Entity<VehicleTrip>(entity =>
        {
            entity.ToTable("vehicles_trips");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.AssetId).HasColumnName("asset_id");
            entity.Property(e => e.VehicleNumber).HasColumnName("vehicle_number").HasMaxLength(50).IsRequired();
            entity.Property(e => e.TrackerId).HasColumnName("tracker_id").HasMaxLength(100).IsRequired();
            entity.Property(e => e.TripReference).HasColumnName("trip_reference").HasMaxLength(100).IsRequired();
            entity.Property(e => e.SiteId).HasColumnName("site_id").IsRequired();
            entity.Property(e => e.LastLat).HasColumnName("last_lat").HasPrecision(9, 6);
            entity.Property(e => e.LastLng).HasColumnName("last_lng").HasPrecision(9, 6);
            entity.Property(e => e.LastGpsAt).HasColumnName("last_gps_at");
            entity.Property(e => e.LoadStatus).HasColumnName("load_status").HasConversion<string>().HasMaxLength(50).IsRequired();
            entity.Property(e => e.Eta).HasColumnName("eta");
            entity.Property(e => e.DwellMinutes).HasColumnName("dwell_minutes").HasDefaultValue(0).IsRequired();

            entity.HasOne(e => e.Asset)
                .WithMany(a => a.VehiclesTrips)
                .HasForeignKey(e => e.AssetId)
                .OnDelete(DeleteBehavior.SetNull);

            entity.HasOne(e => e.Site)
                .WithMany(s => s.VehiclesTrips)
                .HasForeignKey(e => e.SiteId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(e => new { e.VehicleNumber, e.TripReference }).IsUnique();
            entity.HasIndex(e => e.TrackerId);
        });

        modelBuilder.Entity<Incident>(entity =>
        {
            entity.ToTable("incidents");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.SiteId).HasColumnName("site_id").IsRequired();
            entity.Property(e => e.AssetId).HasColumnName("asset_id");
            entity.Property(e => e.Title).HasColumnName("title").HasMaxLength(300).IsRequired();
            entity.Property(e => e.Severity).HasColumnName("severity").HasConversion<string>().HasMaxLength(50).IsRequired();
            entity.Property(e => e.Status).HasColumnName("status").HasConversion<string>().HasMaxLength(50).IsRequired();
            entity.Property(e => e.AssignedUserId).HasColumnName("assigned_user_id");
            entity.Property(e => e.AckDueAt).HasColumnName("ack_due_at");
            entity.Property(e => e.AcknowledgedAt).HasColumnName("acknowledged_at");
            entity.Property(e => e.ResolvedAt).HasColumnName("resolved_at");
            entity.Property(e => e.NextAction).HasColumnName("next_action").HasMaxLength(500);
            entity.Property(e => e.CreatedAt).HasColumnName("created_at").IsRequired();

            entity.HasOne(e => e.Site)
                .WithMany(s => s.Incidents)
                .HasForeignKey(e => e.SiteId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(e => e.Asset)
                .WithMany(a => a.Incidents)
                .HasForeignKey(e => e.AssetId)
                .OnDelete(DeleteBehavior.SetNull);

            entity.HasOne(e => e.AssignedUser)
                .WithMany(u => u.AssignedIncidents)
                .HasForeignKey(e => e.AssignedUserId)
                .OnDelete(DeleteBehavior.SetNull);

            entity.HasIndex(e => new { e.Status, e.Severity });
            entity.HasIndex(e => e.SiteId);
        });

        modelBuilder.Entity<IncidentEvent>(entity =>
        {
            entity.ToTable("incident_events");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.IncidentId).HasColumnName("incident_id").IsRequired();
            entity.Property(e => e.ActorUserId).HasColumnName("actor_user_id");
            entity.Property(e => e.EventType).HasColumnName("event_type").HasConversion<string>().HasMaxLength(50).IsRequired();
            entity.Property(e => e.Message).HasColumnName("message").HasColumnType("text").IsRequired();
            entity.Property(e => e.EvidenceRef).HasColumnName("evidence_ref").HasColumnType("text");
            entity.Property(e => e.CreatedAt).HasColumnName("created_at").IsRequired();

            entity.HasOne(e => e.Incident)
                .WithMany(i => i.Events)
                .HasForeignKey(e => e.IncidentId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(e => e.ActorUser)
                .WithMany(u => u.IncidentEvents)
                .HasForeignKey(e => e.ActorUserId)
                .OnDelete(DeleteBehavior.SetNull);

            entity.HasIndex(e => new { e.IncidentId, e.CreatedAt });
        });

        modelBuilder.Entity<WallLayout>(entity =>
        {
            entity.ToTable("wall_layouts");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.SiteId).HasColumnName("site_id").IsRequired();
            entity.Property(e => e.Name).HasColumnName("name").HasMaxLength(200).IsRequired();
            entity.Property(e => e.LayoutType).HasColumnName("layout_type").HasConversion<string>().HasMaxLength(50).IsRequired();
            entity.Property(e => e.ConfigJson).HasColumnName("config_json").HasColumnType("jsonb").IsRequired();
            entity.Property(e => e.Version).HasColumnName("version").HasDefaultValue(1).IsRequired();
            entity.Property(e => e.IsPublished).HasColumnName("is_published").HasDefaultValue(false).IsRequired();
            entity.Property(e => e.IdleTimeoutSeconds).HasColumnName("idle_timeout_seconds").HasDefaultValue(60).IsRequired();
            entity.Property(e => e.UpdatedBy).HasColumnName("updated_by").IsRequired();
            entity.Property(e => e.UpdatedAt).HasColumnName("updated_at").IsRequired();

            entity.HasOne(e => e.Site)
                .WithMany(s => s.WallLayouts)
                .HasForeignKey(e => e.SiteId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(e => e.UpdatedByUser)
                .WithMany(u => u.UpdatedWallLayouts)
                .HasForeignKey(e => e.UpdatedBy)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(e => new { e.SiteId, e.Name, e.Version }).IsUnique();
        });

        modelBuilder.Entity<AuditLog>(entity =>
        {
            entity.ToTable("audit_logs");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.UserId).HasColumnName("user_id");
            entity.Property(e => e.Action).HasColumnName("action").HasMaxLength(150).IsRequired();
            entity.Property(e => e.ResourceType).HasColumnName("resource_type").HasMaxLength(100).IsRequired();
            entity.Property(e => e.ResourceId).HasColumnName("resource_id").HasMaxLength(150).IsRequired();
            entity.Property(e => e.DetailsJson).HasColumnName("details_json").HasColumnType("jsonb").IsRequired();
            entity.Property(e => e.CreatedAt).HasColumnName("created_at").IsRequired();

            entity.HasOne(e => e.User)
                .WithMany(u => u.AuditLogs)
                .HasForeignKey(e => e.UserId)
                .OnDelete(DeleteBehavior.SetNull);

            entity.HasIndex(e => e.CreatedAt);
            entity.HasIndex(e => new { e.ResourceType, e.ResourceId });
        });
    }
}

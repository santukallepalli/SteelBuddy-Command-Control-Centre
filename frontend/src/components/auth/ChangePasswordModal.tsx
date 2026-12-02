import { useState, type FormEvent } from 'react';
import { AlertOctagon, CheckCircle2, KeyRound } from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { CommandButton } from '../ui/CommandButton';
import { ModalDialog } from '../ui/ModalDialog';

interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
}

export function ChangePasswordModal({ open, onClose }: ChangePasswordModalProps) {
  const { changePassword } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const resetAndClose = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setError(null);
    setSuccess(false);
    onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSuccess(false);

    if (!currentPassword || !newPassword) {
      setError('Current password and new password are required.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await changePassword(currentPassword, newPassword);
      setSuccess(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Unable to update password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={resetAndClose}
      title="Change Operator Password"
      subtitle="Updating your password revokes all other active sessions automatically."
      maxWidthClass="max-w-md"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>Password updated. Other active sessions have been revoked.</span>
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#334E68]">
            Current Password
          </label>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            autoComplete="current-password"
            className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0D243C] placeholder-[#94A3B8] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
            required
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#334E68]">
            New Password (min 8 chars)
          </label>
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            autoComplete="new-password"
            className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0D243C] placeholder-[#94A3B8] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
            required
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#334E68]">
            Confirm New Password
          </label>
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0D243C] placeholder-[#94A3B8] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
            required
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <CommandButton variant="ghost" size="sm" onClick={resetAndClose}>
            Close
          </CommandButton>
          <CommandButton
            type="submit"
            variant="primary"
            size="sm"
            icon={KeyRound}
            loading={submitting}
          >
            Update Password
          </CommandButton>
        </div>
      </form>
    </ModalDialog>
  );
}

import React, { useState } from 'react';
import {
  ArrowLeft,
  HelpCircle,
  LogOut,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useAetheria } from '../context/AetheriaContext';
import {
  Card,
  DangerButton,
  IconButton,
  Input,
  Modal,
  PrimaryButton,
  SecondaryButton,
  SegmentedControl,
  Toggle,
} from '../components/ui';

export const SettingsScreen: React.FC = () => {
  const {
    profile,
    settings,
    isOffline,
    setIsOffline,
    triggerLoadingPreview,
    updateProfile,
    updateSettings,
    setSubView,
    setRoute,
    resetDemoState,
    logout,
    deleteAccount,
    pushToast,
  } = useAetheria();

  const [username, setUsername] = useState(profile.username);
  const [email, setEmail] = useState(profile.email);
  const [modal, setModal] = useState<'password' | 'help' | 'logout' | 'delete' | null>(null);
  const [newPassword, setNewPassword] = useState('');

  return (
    <div className="space-y-4 animate-page-enter pb-8">
      <div className="flex items-center justify-between gap-2">
        <IconButton aria-label="Back to Profile" onClick={() => setSubView(null)}>
          <ArrowLeft className="w-4 h-4" />
        </IconButton>
        <span className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[15px] text-[#B8A9D9]">
          Settings
        </span>
        <div className="w-11" />
      </div>

      {/* Account */}
      <Card className="space-y-3">
        <h3 className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[15px] text-[#F5F3FF]">
          Account
        </h3>
        <Input
          label="Hero Username"
          value={username}
          onChange={e => setUsername(e.target.value)}
        />
        <Input label="Email" type="email" value={email} onChange={e => setEmail(e.target.value)} />
        <div className="grid grid-cols-2 gap-2 pt-1">
          <SecondaryButton
            onClick={() => {
              updateProfile({ username: username.trim() || 'Kael', email: email.trim() });
              pushToast({ title: 'Account Saved', tone: 'success' });
            }}
          >
            Save Profile
          </SecondaryButton>
          <SecondaryButton onClick={() => setModal('password')}>Change Password</SecondaryButton>
        </div>
      </Card>

      {/* Notifications */}
      <Card className="space-y-3">
        <h3 className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[15px] text-[#F5F3FF]">
          Notifications & Reminders
        </h3>
        <Toggle
          label="Workout Quest Alerts"
          description="Daily training prompt for Boss Strikes"
          checked={settings.workoutReminders}
          onChange={v => updateSettings({ workoutReminders: v })}
        />
        <Toggle
          label="Hydration Elixir Alerts"
          description="Gentle 2-hour water glass nudges"
          checked={settings.hydrationReminders}
          onChange={v => updateSettings({ hydrationReminders: v })}
        />
        <Input
          label="Evening Habit Reminder"
          type="time"
          value={settings.habitReminderTime}
          onChange={e => updateSettings({ habitReminderTime: e.target.value })}
        />
      </Card>

      {/* Units */}
      <Card className="space-y-3">
        <h3 className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[15px] text-[#F5F3FF]">
          Measurement Units
        </h3>
        <div className="space-y-2.5">
          <div>
            <div className="text-[12px] text-[#B8A9D9] mb-1.5">Weight</div>
            <SegmentedControl
              options={[
                { id: 'kg', label: 'Kilograms (kg)' },
                { id: 'lb', label: 'Pounds (lb)' },
              ]}
              value={settings.unitsWeight}
              onChange={v => updateSettings({ unitsWeight: v })}
            />
          </div>
          <div>
            <div className="text-[12px] text-[#B8A9D9] mb-1.5">Distance</div>
            <SegmentedControl
              options={[
                { id: 'km', label: 'Kilometers (km)' },
                { id: 'mi', label: 'Miles (mi)' },
              ]}
              value={settings.unitsDistance}
              onChange={v => updateSettings({ unitsDistance: v })}
            />
          </div>
        </div>
      </Card>

      {/* Privacy & Theme */}
      <Card className="space-y-3">
        <h3 className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[15px] text-[#F5F3FF]">
          Privacy & Display
        </h3>
        <Toggle
          label="Public Hero Profile"
          description="Allow allies to view your gear & rank"
          checked={settings.publicProfile}
          onChange={v => updateSettings({ publicProfile: v })}
        />
        <Toggle
          label="Share Guild Activity"
          description="Post workout Boss Strikes to guild feed"
          checked={settings.showGuildActivity}
          onChange={v => updateSettings({ showGuildActivity: v })}
        />
        <Toggle
          label="High Arcane Glow"
          description="Soft purple card luminescence"
          checked={settings.glowIntensity === 'high'}
          onChange={v => updateSettings({ glowIntensity: v ? 'high' : 'subtle' })}
        />
        <Toggle
          label="Reduced Motion"
          description="Minimize burst & shimmer animations"
          checked={settings.reducedMotion}
          onChange={v => updateSettings({ reducedMotion: v })}
        />
      </Card>

      {/* Prototype State Verification Tools */}
      <Card className="space-y-2.5">
        <h3 className="font-rajdhani font-bold uppercase tracking-[0.08em] text-[15px] text-[#F5F3FF]">
          Prototype Preview Tools
        </h3>
        <Toggle
          label="Simulate Offline Banner"
          checked={isOffline}
          onChange={setIsOffline}
        />
        <div className="grid grid-cols-2 gap-2">
          <SecondaryButton
            onClick={() => {
              setSubView(null);
              triggerLoadingPreview();
            }}
          >
            Preview Skeletons
          </SecondaryButton>
          <SecondaryButton onClick={() => setRoute('onboarding')}>
            Character Wizard
          </SecondaryButton>
        </div>
        <SecondaryButton
          fullWidth
          leftIcon={<RotateCcw className="w-4 h-4" />}
          onClick={resetDemoState}
        >
          Reset Kael Demo Data
        </SecondaryButton>
      </Card>

      {/* Help, Logout, Delete */}
      <Card className="space-y-2.5">
        <SecondaryButton
          fullWidth
          leftIcon={<HelpCircle className="w-4 h-4" />}
          onClick={() => setModal('help')}
        >
          Help & Support
        </SecondaryButton>
        <SecondaryButton
          fullWidth
          leftIcon={<LogOut className="w-4 h-4" />}
          onClick={() => setModal('logout')}
        >
          Log Out
        </SecondaryButton>
        <DangerButton
          fullWidth
          leftIcon={<Trash2 className="w-4 h-4" />}
          onClick={() => setModal('delete')}
        >
          Delete Account
        </DangerButton>
      </Card>

      {/* Modals */}
      <Modal
        isOpen={modal !== null}
        onClose={() => setModal(null)}
        title={
          modal === 'password'
            ? 'Update Password'
            : modal === 'help'
            ? 'Aetheria Support'
            : modal === 'logout'
            ? 'Leave Citadel?'
            : 'Delete Hero Account?'
        }
      >
        {modal === 'password' && (
          <div className="space-y-4">
            <Input
              label="New Password"
              isPassword
              placeholder="Minimum 6 characters"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
            />
            <PrimaryButton
              onClick={() => {
                setModal(null);
                setNewPassword('');
                pushToast({ title: 'Password Updated', tone: 'success' });
              }}
            >
              Confirm New Password
            </PrimaryButton>
          </div>
        )}

        {modal === 'help' && (
          <div className="space-y-4 text-[13px] text-[#B8A9D9]">
            <p>
              Need help with quests, streaks, or Kingdom Bosses? Reach the Citadel Guildmasters at{' '}
              <span className="text-[#F5F3FF] font-semibold">support@aetheria.quest</span>.
            </p>
            <PrimaryButton onClick={() => setModal(null)}>Got It</PrimaryButton>
          </div>
        )}

        {modal === 'logout' && (
          <div className="space-y-4">
            <p className="text-[13px] text-[#B8A9D9]">
              Your hero progress will remain saved so you can return anytime.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <SecondaryButton onClick={() => setModal(null)}>Cancel</SecondaryButton>
              <PrimaryButton
                onClick={() => {
                  setModal(null);
                  logout();
                }}
              >
                Log Out
              </PrimaryButton>
            </div>
          </div>
        )}

        {modal === 'delete' && (
          <div className="space-y-4">
            <p className="text-[13px] text-[#FDA4AF]">
              This clears your local hero save and returns to the Login portal.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <SecondaryButton onClick={() => setModal(null)}>Keep Hero</SecondaryButton>
              <DangerButton
                onClick={() => {
                  setModal(null);
                  deleteAccount();
                }}
              >
                Delete
              </DangerButton>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

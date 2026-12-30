/**
 * VoxGuard — Mock Contact Directory & Unknown Caller Profiles
 *
 * Used by the mobile call simulator to demonstrate:
 *  - Saved contacts keeping the floating overlay HUD dormant
 *  - Unknown / unsaved numbers auto-triggering the floating side pop-up
 */

export const CALLER_PROFILES = [
  {
    id: 'saved-mom',
    name: 'Mom',
    number: '+91 98110 44210',
    location: 'Jaipur · Mobile',
    isSaved: true,
    avatarInitials: 'MK',
    avatarColor: 'from-emerald-500 to-teal-600',
    relationship: 'Saved Contact · Family',
  },
  {
    id: 'saved-rohan',
    name: 'Rohan Sharma',
    number: '+91 98201 77812',
    location: 'Bengaluru · Work',
    isSaved: true,
    avatarInitials: 'RS',
    avatarColor: 'from-indigo-500 to-blue-600',
    relationship: 'Saved Contact · Colleague',
  },
  {
    id: 'unknown-realestate',
    name: '+91 93118 09241',
    number: '+91 93118 09241',
    location: 'Delhi NCR · Unknown',
    isSaved: false,
    avatarInitials: '?',
    avatarColor: 'from-slate-500 to-slate-600',
    relationship: 'Unsaved Number',
  },
  {
    id: 'unknown-crypto',
    name: '+91 80471 65209',
    number: '+91 80471 65209',
    location: 'Karnataka · VoIP Route',
    isSaved: false,
    avatarInitials: '?',
    avatarColor: 'from-slate-500 to-slate-600',
    relationship: 'Unsaved Number',
  },
  {
    id: 'unknown-loan',
    name: '+91 79489 11204',
    number: '+91 79489 11204',
    location: 'Mumbai · Telemarketer?',
    isSaved: false,
    avatarInitials: '?',
    avatarColor: 'from-slate-500 to-slate-600',
    relationship: 'Unsaved Number',
  },
  {
    id: 'unknown-kyc',
    name: '+91 62914 88310',
    number: '+91 62914 88310',
    location: 'Kolkata · Unverified',
    isSaved: false,
    avatarInitials: '?',
    avatarColor: 'from-slate-500 to-slate-600',
    relationship: 'Unsaved Number',
  },
  {
    id: 'unknown-digital-arrest',
    name: '+91 99204 51098',
    number: '+91 99204 51098',
    location: 'Mumbai · Unverified',
    isSaved: false,
    avatarInitials: '!',
    avatarColor: 'from-slate-600 to-slate-700',
    relationship: 'Unsaved Number',
  },
  {
    id: 'unknown-cloned-family',
    name: '+91 96502 31487',
    number: '+91 96502 31487',
    location: 'Unknown Circle · Relay',
    isSaved: false,
    avatarInitials: '!',
    avatarColor: 'from-slate-600 to-slate-700',
    relationship: 'Unsaved Number',
  },
  {
    id: 'unknown-otp',
    name: '+91 70119 48206',
    number: '+91 70119 48206',
    location: 'Noida · Unverified',
    isSaved: false,
    avatarInitials: '!',
    avatarColor: 'from-slate-600 to-slate-700',
    relationship: 'Unsaved Number',
  },
  {
    id: 'unknown-boss-clone',
    name: '+91 98188 73019',
    number: '+91 98188 73019',
    location: 'Gurugram · Spoof Suspect',
    isSaved: false,
    avatarInitials: '!',
    avatarColor: 'from-slate-600 to-slate-700',
    relationship: 'Unsaved Number',
  },
];

export function getCallerById(id) {
  return CALLER_PROFILES.find((c) => c.id === id) ?? CALLER_PROFILES[2];
}

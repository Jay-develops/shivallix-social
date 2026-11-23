// Public settings for the dashboard. Nothing in this file is secret:
// Firebase web config, app IDs and OAuth client IDs are designed to be public.
// Secrets (Meta app secret, Google client secret, service account) live only
// in the GitHub repo's Actions secrets.

export const firebaseConfig = {
  apiKey: 'AIzaSyDMHcogcnd_F32YykS20B2tZpdLmJY-5xA',
  authDomain: 'shivallix-agency-web.firebaseapp.com',
  projectId: 'shivallix-agency-web',
  storageBucket: 'shivallix-agency-web.firebasestorage.app',
  messagingSenderId: '1075514695456',
  appId: '1:1075514695456:web:6998fc61e98dc7b751c145',
};

// Who can sign in. Keep in sync with socialUser() in the Firestore rules —
// the rules are what actually enforce it; this list only drives the UI.
export const ALLOWED_EMAILS = [
  'prajapatijay644@gmail.com',
  'shivangisingh.bxr@gmail.com',
];

export const SITE_URL = 'https://social.shivallix.in';

export const META = {
  appId: '1111826378386013',
  configId: '1485293110363387', // Facebook Login for Business configuration "Social Dashboard"
  graphVersion: 'v23.0',
};

export const GOOGLE = {
  clientId: '141745666145-cldik6ip8f0vi4al1ci9h50h99nrgs5a.apps.googleusercontent.com',
  scopes: [
    'https://www.googleapis.com/auth/youtube.readonly',
    'https://www.googleapis.com/auth/yt-analytics.readonly',
  ],
};

// The GitHub workflow that the "Sync now" button starts.
// The token itself is saved from the dashboard's Settings panel (into Firestore,
// readable only by the allowed accounts), never committed here.
export const GITHUB = {
  owner: 'Jay-develops',
  repo: 'shivallix-social',
  workflow: 'sync.yml',
  ref: 'main',
};

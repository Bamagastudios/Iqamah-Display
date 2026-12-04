import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'org.tajweedusa.masjidtv',
  appName: 'Masjid TV',
  webDir: 'dist',
  // The display is built into the app (webDir) — it needs no web host, so the screen keeps
  // running if a hosting account is paused or the internet drops. It talks to DatoCMS,
  // Supabase and the website feed directly; prayer times are computed on the TV when the
  // feed is down. Updates ship as a new APK.
  android: {
    allowMixedContent: false,
  },
};

export default config;

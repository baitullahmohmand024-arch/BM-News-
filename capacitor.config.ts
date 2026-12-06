/**
 * Capacitor configuration for building the BM NEWS Android APK via GitHub Actions.
 *
 * Before building a release APK, set CAPACITOR_SERVER_URL in GitHub Secrets
 * (or VITE_API_BASE_URL during `npm run build`) to point to your deployed
 * cloud backend URL so the Android app communicates with your 24/7 automation server.
 */
const config = {
  appId: 'com.bmnews.app',
  appName: 'BM NEWS',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#070D19',
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      backgroundColor: '#070D19',
      showSpinner: false,
    },
  },
};

export default config;

/**
 * @format
 */

// Secure random numbers for Just Us encryption keys; must load before anything uses them.
import 'react-native-get-random-values';
import './src/units/GlobalFontSetup';
import { AppRegistry } from 'react-native';
import App from './App';
import { name as appName } from './app.json';
import { registerBackgroundPushHandler } from './src/services/pushNotificationService';

registerBackgroundPushHandler();

AppRegistry.registerComponent(appName, () => App);

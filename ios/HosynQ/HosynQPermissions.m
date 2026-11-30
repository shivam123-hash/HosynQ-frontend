#import <Foundation/Foundation.h>
#import <React/RCTBridgeModule.h>
#import <CoreLocation/CoreLocation.h>
#import <AVFoundation/AVFoundation.h>
#import <Photos/Photos.h>
#import <UserNotifications/UserNotifications.h>

@interface HosynQPermissions : NSObject <RCTBridgeModule, CLLocationManagerDelegate>
@property (nonatomic, strong, nullable) CLLocationManager *locationManager;
@property (nonatomic, copy, nullable) RCTPromiseResolveBlock locationResolve;
@end

@implementation HosynQPermissions

RCT_EXPORT_MODULE(HosynQPermissions);

+ (BOOL)requiresMainQueueSetup {
  return NO;
}

- (NSString *)mapLocationStatus:(CLAuthorizationStatus)status {
  switch (status) {
    case kCLAuthorizationStatusAuthorizedAlways:
      return @"always";
    case kCLAuthorizationStatusAuthorizedWhenInUse:
      return @"when_in_use";
    case kCLAuthorizationStatusDenied:
    case kCLAuthorizationStatusRestricted:
      return @"denied";
    case kCLAuthorizationStatusNotDetermined:
    default:
      return @"not_asked";
  }
}

- (NSString *)mapCameraStatus:(AVAuthorizationStatus)status {
  switch (status) {
    case AVAuthorizationStatusAuthorized:
      return @"allowed";
    case AVAuthorizationStatusDenied:
    case AVAuthorizationStatusRestricted:
      return @"denied";
    case AVAuthorizationStatusNotDetermined:
    default:
      return @"not_asked";
  }
}

- (NSString *)mapPhotosStatus:(PHAuthorizationStatus)status {
  if (@available(iOS 14, *)) {
    if (status == PHAuthorizationStatusLimited) {
      return @"limited";
    }
  }
  switch (status) {
    case PHAuthorizationStatusAuthorized:
      return @"allowed";
    case PHAuthorizationStatusDenied:
    case PHAuthorizationStatusRestricted:
      return @"denied";
    case PHAuthorizationStatusNotDetermined:
    default:
      return @"not_asked";
  }
}

- (NSString *)mapNotificationStatus:(UNAuthorizationStatus)status {
  switch (status) {
    case UNAuthorizationStatusAuthorized:
    case UNAuthorizationStatusProvisional:
      return @"allowed";
    case UNAuthorizationStatusDenied:
      return @"denied";
    case UNAuthorizationStatusNotDetermined:
    default:
      if (@available(iOS 14.0, *)) {
        if (status == UNAuthorizationStatusEphemeral) {
          return @"allowed";
        }
      }
      return @"not_asked";
  }
}

- (NSString *)currentMicrophoneStatus {
  if (@available(iOS 17.0, *)) {
    AVAudioApplicationRecordPermission perm = AVAudioApplication.sharedApplication.recordPermission;
    switch (perm) {
      case AVAudioApplicationRecordPermissionGranted:
        return @"allowed";
      case AVAudioApplicationRecordPermissionDenied:
        return @"denied";
      case AVAudioApplicationRecordPermissionUndetermined:
      default:
        return @"not_asked";
    }
  } else {
    AVAudioSessionRecordPermission perm = [[AVAudioSession sharedInstance] recordPermission];
    switch (perm) {
      case AVAudioSessionRecordPermissionGranted:
        return @"allowed";
      case AVAudioSessionRecordPermissionDenied:
        return @"denied";
      case AVAudioSessionRecordPermissionUndetermined:
      default:
        return @"not_asked";
    }
  }
}

- (NSDictionary *)syncStatusesExcludingNotifications {
  CLAuthorizationStatus locStatus;
  if (@available(iOS 14.0, *)) {
    CLLocationManager *mgr = [[CLLocationManager alloc] init];
    locStatus = mgr.authorizationStatus;
  } else {
    locStatus = [CLLocationManager authorizationStatus];
  }

  AVAuthorizationStatus camStatus = [AVCaptureDevice authorizationStatusForMediaType:AVMediaTypeVideo];

  PHAuthorizationStatus photoStatus;
  if (@available(iOS 14, *)) {
    photoStatus = [PHPhotoLibrary authorizationStatusForAccessLevel:PHAccessLevelReadWrite];
  } else {
    photoStatus = [PHPhotoLibrary authorizationStatus];
  }

  return @{
    @"location": [self mapLocationStatus:locStatus],
    @"camera": [self mapCameraStatus:camStatus],
    @"photos": [self mapPhotosStatus:photoStatus],
    @"microphone": [self currentMicrophoneStatus],
  };
}

RCT_EXPORT_METHOD(getPermissionsStatus:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  [[UNUserNotificationCenter currentNotificationCenter]
      getNotificationSettingsWithCompletionHandler:^(UNNotificationSettings * _Nonnull settings) {
        NSMutableDictionary *result = [[self syncStatusesExcludingNotifications] mutableCopy];
        result[@"notifications"] = [self mapNotificationStatus:settings.authorizationStatus];
        resolve(result);
      }];
}

RCT_EXPORT_METHOD(requestPermission:(NSString *)key
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  if ([key isEqualToString:@"camera"]) {
    [AVCaptureDevice requestAccessForMediaType:AVMediaTypeVideo completionHandler:^(BOOL granted) {
      resolve(granted ? @"allowed" : @"denied");
    }];
    return;
  }

  if ([key isEqualToString:@"photos"]) {
    if (@available(iOS 14, *)) {
      [PHPhotoLibrary requestAuthorizationForAccessLevel:PHAccessLevelReadWrite handler:^(PHAuthorizationStatus status) {
        resolve([self mapPhotosStatus:status]);
      }];
    } else {
      [PHPhotoLibrary requestAuthorization:^(PHAuthorizationStatus status) {
        resolve([self mapPhotosStatus:status]);
      }];
    }
    return;
  }

  if ([key isEqualToString:@"notifications"]) {
    UNAuthorizationOptions options = UNAuthorizationOptionAlert | UNAuthorizationOptionSound | UNAuthorizationOptionBadge;
    [[UNUserNotificationCenter currentNotificationCenter]
        requestAuthorizationWithOptions:options
                      completionHandler:^(BOOL granted, NSError * _Nullable error) {
                        [[UNUserNotificationCenter currentNotificationCenter]
                            getNotificationSettingsWithCompletionHandler:^(UNNotificationSettings * _Nonnull settings) {
                              resolve([self mapNotificationStatus:settings.authorizationStatus]);
                            }];
                      }];
    return;
  }

  if ([key isEqualToString:@"microphone"]) {
    if (@available(iOS 17.0, *)) {
      [AVAudioApplication requestRecordPermissionWithCompletionHandler:^(BOOL granted) {
        resolve(granted ? @"allowed" : @"denied");
      }];
    } else {
      [[AVAudioSession sharedInstance] requestRecordPermission:^(BOOL granted) {
        resolve(granted ? @"allowed" : @"denied");
      }];
    }
    return;
  }

  if ([key isEqualToString:@"location"]) {
    dispatch_async(dispatch_get_main_queue(), ^{
      if (self.locationResolve) {
        self.locationResolve(@"not_asked");
        self.locationResolve = nil;
      }
      CLLocationManager *mgr = [[CLLocationManager alloc] init];
      CLAuthorizationStatus current;
      if (@available(iOS 14.0, *)) {
        current = mgr.authorizationStatus;
      } else {
        current = [CLLocationManager authorizationStatus];
      }
      if (current != kCLAuthorizationStatusNotDetermined) {
        resolve([self mapLocationStatus:current]);
        return;
      }
      self.locationManager = mgr;
      self.locationResolve = resolve;
      mgr.delegate = self;
      [mgr requestWhenInUseAuthorization];
    });
    return;
  }

  resolve(@"not_asked");
}

#pragma mark - CLLocationManagerDelegate

- (void)locationManagerDidChangeAuthorization:(CLLocationManager *)manager {
  CLAuthorizationStatus status;
  if (@available(iOS 14.0, *)) {
    status = manager.authorizationStatus;
  } else {
    status = [CLLocationManager authorizationStatus];
  }
  if (status == kCLAuthorizationStatusNotDetermined) {
    return;
  }
  if (self.locationResolve) {
    RCTPromiseResolveBlock res = self.locationResolve;
    self.locationResolve = nil;
    self.locationManager.delegate = nil;
    self.locationManager = nil;
    res([self mapLocationStatus:status]);
  }
}

- (void)locationManager:(CLLocationManager *)manager didChangeAuthorizationStatus:(CLAuthorizationStatus)status {
  if (status == kCLAuthorizationStatusNotDetermined) {
    return;
  }
  if (self.locationResolve) {
    RCTPromiseResolveBlock res = self.locationResolve;
    self.locationResolve = nil;
    self.locationManager.delegate = nil;
    self.locationManager = nil;
    res([self mapLocationStatus:status]);
  }
}

@end

#import <Foundation/Foundation.h>
#import <UIKit/UIKit.h>
#import <React/RCTBridgeModule.h>
#import <React/RCTUtils.h>
#import <CoreLocation/CoreLocation.h>
#import <AVFoundation/AVFoundation.h>
#import <Photos/Photos.h>
#import <UserNotifications/UserNotifications.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>

@interface HosynQPermissions : NSObject <RCTBridgeModule, CLLocationManagerDelegate, UIDocumentPickerDelegate>
@property (nonatomic, strong, nullable) CLLocationManager *locationManager;
@property (nonatomic, copy, nullable) RCTPromiseResolveBlock locationResolve;
@property (nonatomic, copy, nullable) RCTPromiseResolveBlock documentResolve;
@property (nonatomic, copy, nullable) RCTPromiseRejectBlock documentReject;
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
    [[AVAudioSession sharedInstance] requestRecordPermission:^(BOOL granted) {
      resolve(granted ? @"allowed" : @"denied");
    }];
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

#pragma mark - Native Document Picker (PDF / Images)

RCT_EXPORT_METHOD(pickDocument:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  dispatch_async(dispatch_get_main_queue(), ^{
    UIViewController *presenter = RCTPresentedViewController();
    if (!presenter) {
      reject(@"NO_PRESENTER", @"Unable to find a view controller to present document picker.", nil);
      return;
    }

    if (self.documentResolve) {
      self.documentResolve([NSNull null]);
      self.documentResolve = nil;
      self.documentReject = nil;
    }

    self.documentResolve = resolve;
    self.documentReject = reject;

    UIDocumentPickerViewController *picker;
    NSArray<UTType *> *types = @[UTTypePDF, UTTypeImage, UTTypeItem];
    picker = [[UIDocumentPickerViewController alloc] initForOpeningContentTypes:types asCopy:YES];
    picker.delegate = self;
    picker.allowsMultipleSelection = NO;
    [presenter presentViewController:picker animated:YES completion:nil];
  });
}

- (NSString *)mimeTypeForExtension:(NSString *)ext {
  NSString *lower = [ext lowercaseString];
  if ([lower isEqualToString:@"pdf"]) return @"application/pdf";
  if ([lower isEqualToString:@"png"]) return @"image/png";
  if ([lower isEqualToString:@"jpg"] || [lower isEqualToString:@"jpeg"]) return @"image/jpeg";
  if ([lower isEqualToString:@"heic"]) return @"image/heic";
  if ([lower isEqualToString:@"webp"]) return @"image/webp";
  if ([lower isEqualToString:@"gif"]) return @"image/gif";
  if ([lower isEqualToString:@"doc"]) return @"application/msword";
  if ([lower isEqualToString:@"docx"]) return @"application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if ([lower isEqualToString:@"xls"]) return @"application/vnd.ms-excel";
  if ([lower isEqualToString:@"xlsx"]) return @"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if ([lower isEqualToString:@"ppt"]) return @"application/vnd.ms-powerpoint";
  if ([lower isEqualToString:@"pptx"]) return @"application/vnd.openxmlformats-officedocument.presentationml.presentation";
  if ([lower isEqualToString:@"txt"]) return @"text/plain";
  if ([lower isEqualToString:@"csv"]) return @"text/csv";
  if ([lower isEqualToString:@"rtf"]) return @"application/rtf";
  return @"application/octet-stream";
}

- (void)documentPicker:(UIDocumentPickerViewController *)controller didPickDocumentsAtURLs:(NSArray<NSURL *> *)urls {
  RCTPromiseResolveBlock res = self.documentResolve;
  self.documentResolve = nil;
  self.documentReject = nil;
  if (!res) return;

  NSURL *url = urls.firstObject;
  if (!url) {
    res([NSNull null]);
    return;
  }

  BOOL secured = [url startAccessingSecurityScopedResource];
  NSString *fileName = url.lastPathComponent ?: [NSString stringWithFormat:@"document_%lld", (long long)([[NSDate date] timeIntervalSince1970])];
  NSString *tmpPath = [NSTemporaryDirectory() stringByAppendingPathComponent:
      [NSString stringWithFormat:@"%@_%@", [[NSUUID UUID] UUIDString], fileName]];
  NSURL *dstURL = [NSURL fileURLWithPath:tmpPath];

  NSError *copyErr = nil;
  [[NSFileManager defaultManager] copyItemAtURL:url toURL:dstURL error:&copyErr];
  NSURL *finalURL = copyErr ? url : dstURL;

  NSDictionary *attrs = [[NSFileManager defaultManager] attributesOfItemAtPath:finalURL.path error:nil];
  NSNumber *fileSize = attrs[NSFileSize] ?: @(0);
  NSString *mime = [self mimeTypeForExtension:fileName.pathExtension];

  if (secured) {
    [url stopAccessingSecurityScopedResource];
  }

  res(@{
    @"uri": finalURL.absoluteString ?: @"",
    @"name": fileName,
    @"type": mime,
    @"size": fileSize,
  });
}

- (void)documentPickerWasCancelled:(UIDocumentPickerViewController *)controller {
  RCTPromiseResolveBlock res = self.documentResolve;
  self.documentResolve = nil;
  self.documentReject = nil;
  if (res) {
    res([NSNull null]);
  }
}

@end

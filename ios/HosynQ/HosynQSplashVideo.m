#import <Foundation/Foundation.h>
#import <UIKit/UIKit.h>
#import <AVFoundation/AVFoundation.h>
#import <React/RCTBridgeModule.h>
#import <React/RCTUtils.h>

// Plays splash_video.mp4 (bundled in the app) full screen, cropped to fill, muted, on top
// of the key window. play resolves when the video ends or fails, but the overlay STAYS on
// the last frame until hide, so the app can finish building underneath it.
@interface HosynQSplashVideo : NSObject <RCTBridgeModule>
@property (nonatomic, strong, nullable) UIView *overlay;
@property (nonatomic, strong, nullable) AVPlayer *player;
@property (nonatomic, copy, nullable) RCTPromiseResolveBlock resolve;
@property (nonatomic, copy, nullable) AVAudioSessionCategory previousCategory;
@end

@implementation HosynQSplashVideo

RCT_EXPORT_MODULE(HosynQSplashVideo);

+ (BOOL)requiresMainQueueSetup {
  return NO;
}

- (dispatch_queue_t)methodQueue {
  return dispatch_get_main_queue();
}

- (UIWindow *)keyWindow {
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
    if (![scene isKindOfClass:[UIWindowScene class]]) continue;
    for (UIWindow *window in ((UIWindowScene *)scene).windows) {
      if (window.isKeyWindow) return window;
    }
  }
  return RCTKeyWindow();
}

RCT_EXPORT_METHOD(play:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  NSURL *url = [[NSBundle mainBundle] URLForResource:@"splash_video" withExtension:@"mp4"];
  UIWindow *window = [self keyWindow];
  if (url == nil || window == nil || self.overlay != nil) {
    resolve(@NO);
    return;
  }
  self.resolve = resolve;

  // Ambient + muted: never stops music the user is already playing.
  // The previous category is restored once the splash is gone.
  AVAudioSession *session = [AVAudioSession sharedInstance];
  self.previousCategory = session.category;
  [session setCategory:AVAudioSessionCategoryAmbient error:nil];

  UIView *overlay = [[UIView alloc] initWithFrame:window.bounds];
  overlay.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
  overlay.backgroundColor = [UIColor colorWithRed:11.0 / 255.0 green:26.0 / 255.0 blue:47.0 / 255.0 alpha:1.0];
  overlay.clipsToBounds = YES;

  AVPlayerItem *item = [AVPlayerItem playerItemWithURL:url];
  AVPlayer *player = [AVPlayer playerWithPlayerItem:item];
  player.muted = YES;

  AVPlayerLayer *layer = [AVPlayerLayer playerLayerWithPlayer:player];
  layer.frame = overlay.bounds;
  layer.videoGravity = AVLayerVideoGravityResizeAspectFill;
  [overlay.layer addSublayer:layer];

  [window addSubview:overlay];
  self.overlay = overlay;
  self.player = player;

  NSNotificationCenter *center = [NSNotificationCenter defaultCenter];
  [center addObserver:self selector:@selector(videoDidEnd:) name:AVPlayerItemDidPlayToEndTimeNotification object:item];
  [center addObserver:self selector:@selector(videoDidFail:) name:AVPlayerItemFailedToPlayToEndTimeNotification object:item];

  [player play];
}

// Fade the overlay out and remove it. JS calls this once the first screen is ready.
RCT_EXPORT_METHOD(hide)
{
  [self removeOverlayAnimated:YES];
}

// Kept for older JS: same as hide.
RCT_EXPORT_METHOD(stop)
{
  [self removeOverlayAnimated:YES];
}

// Ended: AVPlayerLayer keeps showing the last frame, so the overlay stays until hide().
- (void)videoDidEnd:(NSNotification *)note {
  [self resolvePlayed:YES];
}

- (void)videoDidFail:(NSNotification *)note {
  [self resolvePlayed:NO];
}

- (void)resolvePlayed:(BOOL)played {
  dispatch_async(dispatch_get_main_queue(), ^{
    [[NSNotificationCenter defaultCenter] removeObserver:self];
    RCTPromiseResolveBlock resolve = self.resolve;
    self.resolve = nil;
    if (self.previousCategory != nil) {
      [[AVAudioSession sharedInstance] setCategory:self.previousCategory error:nil];
      self.previousCategory = nil;
    }
    if (resolve) resolve(@(played));
  });
}

- (void)removeOverlayAnimated:(BOOL)animated {
  dispatch_async(dispatch_get_main_queue(), ^{
    [self resolvePlayed:NO];
    UIView *overlay = self.overlay;
    self.overlay = nil;
    void (^cleanup)(void) = ^{
      [overlay removeFromSuperview];
      [self.player pause];
      self.player = nil;
    };
    if (overlay == nil) {
      cleanup();
      return;
    }
    if (!animated) {
      cleanup();
      return;
    }
    [UIView animateWithDuration:0.25
                     animations:^{ overlay.alpha = 0; }
                     completion:^(BOOL finished) { cleanup(); }];
  });
}

- (void)invalidate {
  [self removeOverlayAnimated:NO];
}

@end

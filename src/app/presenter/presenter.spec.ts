import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { PLATFORM } from '../platform/platform';
import { FakePlatform } from '../testing/fake-platform';
import { Presenter } from './presenter';

describe('Presenter', () => {
  let platform: FakePlatform;

  function create(): Presenter {
    TestBed.configureTestingModule({
      providers: [Presenter, { provide: PLATFORM, useValue: platform }],
    });
    return TestBed.inject(Presenter);
  }

  /** Lets every answer arrive, and whatever it sets off. */
  const answer = async () => {
    for (let i = 0; i < 3; i += 1) {
      platform.releaseFullScreen();
      await Promise.resolve();
    }
  };

  beforeEach(() => {
    platform = new FakePlatform();
  });

  it('asks for full screen on entering, and gives it up on leaving', async () => {
    const presenter = create();
    expect(presenter.on()).toBe(false);
    presenter.enter();
    await answer();
    expect(presenter.on()).toBe(true);
    expect(platform.fullScreen).toBe(true);
    presenter.leave();
    await answer();
    expect(presenter.on()).toBe(false);
    expect(platform.fullScreen).toBe(false);
  });

  it('does nothing on leaving a view that is off', () => {
    create().leave();
    expect(platform.fullScreenCalls).toEqual([]);
  });

  it('works when full screen is refused', async () => {
    platform.fullScreenRefused = true;
    const presenter = create();
    presenter.enter();
    await answer();
    expect(presenter.on()).toBe(true);
    presenter.leave();
    expect(presenter.on()).toBe(false);
  });

  it('leaves when the browser leaves full screen by itself', async () => {
    const presenter = create();
    presenter.enter();
    await answer();
    platform.browserLeavesFullScreen();
    expect(presenter.on()).toBe(false);
  });

  // Both events are delivered later, and by then both say the page is not full screen.
  it('leaves when full screen is gone before the browser said it had arrived', () => {
    platform.fullScreenHeld = true;
    const presenter = create();
    presenter.enter();
    platform.announceFullScreen(false);
    platform.announceFullScreen(false);
    expect(presenter.on()).toBe(false);
  });

  it('gives up a full screen that arrives after the person has left', async () => {
    platform.fullScreenHeld = true;
    const presenter = create();
    presenter.enter();
    presenter.leave();
    await answer();
    expect(presenter.on()).toBe(false);
    expect(platform.fullScreen).toBe(false);
    expect(platform.fullScreenCalls.at(-1)).toBe(false);
  });

  it('gives up a late full screen even from a browser that reports no change', async () => {
    platform.onFullScreenChange = () => () => undefined;
    platform.fullScreenHeld = true;
    const presenter = create();
    presenter.enter();
    presenter.leave();
    await answer();
    expect(platform.fullScreen).toBe(false);
  });

  it('gives up full screen that the browser reports while the view is off', async () => {
    create();
    platform.fullScreen = true;
    platform.announceFullScreen(true);
    await answer();
    expect(platform.fullScreen).toBe(false);
  });

  it('stays on when the news of an earlier leave arrives after entering again', async () => {
    const presenter = create();
    presenter.enter();
    await answer();
    platform.fullScreenHeld = true;
    presenter.leave();
    presenter.enter();
    // The browser gets to the two requests in turn: out, and in again.
    await answer();
    expect(presenter.on()).toBe(true);
    expect(platform.fullScreen).toBe(true);
  });

  it('agrees with the browser after entering and leaving many times at once', async () => {
    platform.fullScreenHeld = true;
    const presenter = create();
    for (let i = 0; i < 3; i += 1) {
      presenter.enter();
      presenter.leave();
    }
    presenter.enter();
    await answer();
    expect(presenter.on()).toBe(platform.fullScreen);
    presenter.leave();
    await answer();
    expect(platform.fullScreen).toBe(false);
  });

  it('stops listening when it goes', () => {
    create();
    expect(platform.fullScreenListenerCount).toBe(1);
    TestBed.resetTestingModule();
    expect(platform.fullScreenListenerCount).toBe(0);
  });
});

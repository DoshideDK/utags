import { getSettingsValue } from 'browser-extension-settings'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getBookmark, saveTags } from '../storage/bookmarks'
import { getEmojiTags } from '../storage/tags'
import { EventListenerManager } from '../utils/event-listener-manager'
import { advancedPrompt } from './advanced-tag-manager'
import { bindDocumentEvents } from './global-events'

vi.mock('browser-extension-settings', () => ({
  getSettingsValue: vi.fn(),
}))

vi.mock('browser-extension-utils', () => ({
  $: (selector: string) => document.querySelector(selector),
  $$: (selector: string) => [...document.querySelectorAll(selector)],
  addClass: (el: Element, cls: string) => el.classList.add(cls),
  addEventListener: (
    target: EventTarget,
    type: string,
    listener: EventListener,
    options?: boolean | AddEventListenerOptions
  ) => {
    target.addEventListener(type, listener, options)
  },
  get doc() {
    return document
  },
  extendHistoryApi: vi.fn(),
  isTouchScreen: () => false,
  removeClass: (el: Element, cls: string) => el.classList.remove(cls),
}))

vi.mock('../storage/bookmarks', () => ({
  getBookmark: vi.fn(),
  saveTags: vi.fn(),
}))

vi.mock('../storage/tags', () => ({
  getEmojiTags: vi.fn(),
}))

vi.mock('./advanced-tag-manager', () => ({
  advancedPrompt: vi.fn(),
}))

vi.mock('./simple-tag-manger', () => ({
  simplePrompt: vi.fn(),
}))

describe('global-events quick star direct save', () => {
  let eventManager: EventListenerManager
  let button: HTMLButtonElement

  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()

    document.body.innerHTML = ''
    button = document.createElement('button')
    button.className = 'utags_custom_btn'
    button.dataset.utags_key = 'https://linux.do/t/topic/12345'
    button.dataset.utags_meta = JSON.stringify({
      type: 'topic',
      title: 'Test Topic',
    })
    button.dataset.utags_tags = '★'
    document.body.append(button)

    vi.mocked(getEmojiTags).mockResolvedValue(['★'])
    vi.mocked(saveTags).mockResolvedValue(undefined as any)

    eventManager = new EventListenerManager()
    bindDocumentEvents(eventManager)
  })

  afterEach(() => {
    eventManager.removeAllEventListeners()
    vi.useRealTimers()
  })

  it('directly toggles star tag without opening prompt when quickStarDirectSave is enabled', async () => {
    vi.mocked(getSettingsValue).mockImplementation((key: string) => {
      if (key === `quickStarDirectSave_${location.host}`) {
        return true
      }

      return false
    })

    // First click: add star
    vi.mocked(getBookmark).mockReturnValue({
      tags: ['linuxdo'],
      meta: {},
    } as any)

    button.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await vi.runAllTimersAsync()

    expect(advancedPrompt).not.toHaveBeenCalled()
    expect(saveTags).toHaveBeenCalledWith(
      'https://linux.do/t/topic/12345',
      ['★', 'linuxdo'],
      { type: 'topic', title: 'Test Topic' }
    )
    expect(button.classList.contains('starred')).toBe(true)
    expect(button.dataset.utags_tags).toBe('linuxdo')

    // Second click: remove star
    vi.mocked(getBookmark).mockReturnValue({
      tags: ['★', 'linuxdo'],
      meta: {},
    } as any)

    button.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await vi.runAllTimersAsync()

    expect(advancedPrompt).not.toHaveBeenCalled()
    expect(saveTags).toHaveBeenLastCalledWith(
      'https://linux.do/t/topic/12345',
      ['linuxdo'],
      { type: 'topic', title: 'Test Topic' }
    )
    expect(button.classList.contains('starred')).toBe(false)
    expect(button.dataset.utags_tags).toBe('★,linuxdo')
  })

  it('opens prompt when Alt+Clicking even if quickStarDirectSave is enabled', async () => {
    vi.mocked(getSettingsValue).mockImplementation((key: string) => {
      if (key === `quickStarDirectSave_${location.host}`) {
        return true
      }

      return false
    })
    vi.mocked(advancedPrompt).mockResolvedValue(undefined)

    button.dispatchEvent(
      new MouseEvent('click', { bubbles: true, altKey: true })
    )
    await vi.runAllTimersAsync()

    expect(advancedPrompt).toHaveBeenCalledTimes(1)
  })

  it('opens prompt when quickStarDirectSave is disabled', async () => {
    vi.mocked(getSettingsValue).mockReturnValue(false)
    vi.mocked(advancedPrompt).mockResolvedValue(undefined)

    button.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await vi.runAllTimersAsync()

    expect(advancedPrompt).toHaveBeenCalledTimes(1)
  })
})

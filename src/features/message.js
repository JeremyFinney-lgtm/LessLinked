import { showToast, yieldToMain } from '../utils.js'

const LONG_TASK_BUDGET_MS = 50

// Modified from https://gist.github.com/twhitacre/d4536183c22a2f5a8c7c427df04acc90
const selectMessagesForDeletion = async () => {
  const container = document.querySelector(
    '.msg-conversations-container__conversations-list'
  )

  if (!container) {
    showToast(
      'No messages found. Navigate to LinkedIn Messaging and click Select all for deletion again.'
    )
    return
  }

  const loadAllMessages = () =>
    new Promise((resolve) => {
      let height = 0
      let stagnantTicks = 0
      let totalTicks = 0
      const maxTicks = 60

      const interval = setInterval(() => {
        totalTicks++
        const { scrollHeight } = container

        if (scrollHeight > 20000 || totalTicks >= maxTicks) {
          clearInterval(interval)
          resolve()
          return
        }

        if (scrollHeight === height) {
          stagnantTicks++
          if (stagnantTicks >= 3) {
            clearInterval(interval)
            resolve()
            return
          }
        } else {
          stagnantTicks = 0
        }

        height = scrollHeight
        container.scrollTop = scrollHeight
      }, 1000)
    })

  await loadAllMessages()
  const labels = Array.from(container.querySelectorAll('label'))
  let deadline = performance.now() + LONG_TASK_BUDGET_MS

  for (const label of labels) {
    label.click()

    if (performance.now() >= deadline) {
      await yieldToMain()
      deadline = performance.now() + LONG_TASK_BUDGET_MS
    }
  }
  showToast('Click the trash can icon at the top to delete selected messages.')
}

// Add message selection button
export const setupDeleteMessagesButton = () => {
  const menuContainer = document.querySelector(
    '.msg-conversations-container__dropdown-container > div'
  )
  if (!menuContainer) return

  const menu = menuContainer.querySelector('ul')
  if (!menu || menu.querySelector('[data-lesslinked-message-action]')) return

  const selectMenuItem = document.createElement('div')
  selectMenuItem.dataset.lesslinkedMessageAction = 'select-all'

  selectMenuItem.classList.add(
    'artdeco-dropdown__item',
    'artdeco-dropdown__item--is-dropdown',
    'ember-view'
  )
  selectMenuItem.textContent = 'Select all for deletion (LessLinked)'

  selectMenuItem.addEventListener('click', () => {
    document
      .querySelector(
        '.msg-conversations-container__title-row button.artdeco-dropdown__trigger'
      )
      ?.click()
    selectMessagesForDeletion()
  })

  menu.appendChild(selectMenuItem)
}

import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir:'./quality',
  timeout:45000,
  expect:{timeout:6000},
  // Lets --shard split long files. One worker still runs one test at a time.
  fullyParallel:true,
  workers:1,
  reporter:'line',
  use:{ headless:true, viewport:{width:1366,height:768}, screenshot:'only-on-failure' },
  projects:['chromium','webkit'].map(browserName => ({
    name:browserName, use:{
      browserName,
      launchOptions:{ executablePath:process.env[browserName.toUpperCase() + '_EXECUTABLE_PATH'] || undefined }
    }
  }))
})

import { defineConfig } from '@playwright/test';
export default defineConfig({testDir:'./tests',use:{headless:true,viewport:{width:1440,height:1080},launchOptions:{executablePath:'/usr/bin/chromium',args:['--no-sandbox']}},reporter:'list'});

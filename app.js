const express = require('express');
const puppeteer = require('puppeteer');
const cors = require('cors');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Scraper functions
// Add this function at the top after imports
function getBrowserConfig() {
  return {
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--ignore-ssl-errors=yes',
      '--ignore-certificate-errors',
      '--ignore-certificate-errors-spki-list',
      '--disable-web-security',
      '--allow-running-insecure-content',
      '--disable-features=VizDisplayCompositor',
      '--disable-extensions',
      '--disable-plugins',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--no-first-run',
      '--no-zygote',
      '--single-process',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding'
    ]
  };
}

// Then use it in all functions:
async function scrapePumpFun(coinUrl) {
  let browser;
  try {
    browser = await puppeteer.launch(getBrowserConfig());
    
    const page = await browser.newPage();
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36');
    
    await page.goto(coinUrl, { waitUntil: 'networkidle2', timeout: 60000 });
    
    // Wait for the price element to load
    await page.waitForSelector('[data-testid="price-value"]', { timeout: 60000 });
    
    const price = await page.evaluate(() => {
      const priceElement = document.querySelector('[data-testid="price-value"]');
      return priceElement ? priceElement.textContent.trim() : null;
    });
    
    return {
      success: true,
      price: price,
      source: 'pump.fun',
      timestamp: new Date().toISOString()
    };
    
  } catch (error) {
    console.error('Error scraping pump.fun:', error);
    return {
      success: false,
      error: error.message,
      source: 'pump.fun',
      timestamp: new Date().toISOString()
    };
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

async function scrapeFirstLedger(tokenUrl) {
  let browser;
  try {
    browser = await puppeteer.launch(getBrowserConfig());
    
    const page = await browser.newPage();
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36');
    
    await page.goto(tokenUrl, { waitUntil: 'networkidle2', timeout: 60000 });
    
    // Wait for the price element to load
    await page.waitForSelector('.PriceComponent_priceTransition__X76cB', { timeout: 60000 });
    
    const price = await page.evaluate(() => {
      const priceElement = document.querySelector('.PriceComponent_priceTransition__X76cB');
      return priceElement ? priceElement.textContent.trim() : null;
    });
    
    return {
      success: true,
      price: price,
      source: 'firstledger.net',
      timestamp: new Date().toISOString()
    };
    
  } catch (error) {
    console.error('Error scraping firstledger.net:', error);
    return {
      success: false,
      error: error.message,
      source: 'firstledger.net',
      timestamp: new Date().toISOString()
    };
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

// API Routes
app.get('/', (req, res) => {
  res.json({
    message: 'Cryptocurrency Price Scraper API',
    endpoints: {
      '/api/price/solana': 'Get SOLANA (XRPB-SOL) price from pump.fun',
      '/api/price/xrpl': 'Get XRPL (XRPB ON XRP LEDGER) price from firstledger.net',
      '/api/price/both': 'Get prices from both sources'
    }
  });
});

// Route for SOLANA price from pump.fun
app.get('/api/price/solana', async (req, res) => {
  try {
    const result = await scrapePumpFun('https://pump.fun/coin/FJLz7hP4EXVMVnRBtP77V4k55t2BfXuajKQp1gcwpump');
    res.json({
      coin: 'SOLANA (XRPB-SOL)',
      ...result
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      timestamp: new Date().toISOString()
    });
  }
});

// Route for XRPL price from firstledger.net
app.get('/api/price/xrpl', async (req, res) => {
  try {
    const result = await scrapeFirstLedger('https://firstledger.net/token/rsEaYfqdZKNbD3SK55xzcjPm3nDrMj4aUT/5852504200000000000000000000000000000000');
    res.json({
      coin: 'XRPL (XRPB ON XRP LEDGER)',
      ...result
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      timestamp: new Date().toISOString()
    });
  }
});

// Route to get both prices
app.get('/api/price/both', async (req, res) => {
  try {
    const [solanaResult, xrplResult] = await Promise.all([
      scrapePumpFun('https://pump.fun/coin/FJLz7hP4EXVMVnRBtP77V4k55t2BfXuajKQp1gcwpump'),
      scrapeFirstLedger('https://firstledger.net/token/rsEaYfqdZKNbD3SK55xzcjPm3nDrMj4aUT/5852504200000000000000000000000000000000')
    ]);
    
    res.json({
      solana: {
        coin: 'SOLANA (XRPB-SOL)',
        ...solanaResult
      },
      xrpl: {
        coin: 'XRPL (XRPB ON XRP LEDGER)',
        ...xrplResult
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      timestamp: new Date().toISOString()
    });
  }
});

// Custom URL scraping route
app.post('/api/scrape/custom', async (req, res) => {
  const { url, selector, source } = req.body;
  
  if (!url || !selector) {
    return res.status(400).json({
      success: false,
      error: 'URL and selector are required'
    });
  }
  
  let browser;
  try {
    browser = await puppeteer.launch(getBrowserConfig()); // Use the shared config
    
    const page = await browser.newPage();
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36');
    
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
    await page.waitForSelector(selector, { timeout: 60000 });
    
    const content = await page.evaluate((sel) => {
      const element = document.querySelector(sel);
      return element ? element.textContent.trim() : null;
    }, selector);
    
    res.json({
      success: true,
      content: content,
      source: source || 'custom',
      url: url,
      selector: selector,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    console.error('Error in custom scraping:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString()
    });
  } finally {
    if (browser) {
      await browser.close();
    }
  }
});

app.listen(PORT, () => {
  console.log(`🚀 Scraper API running on http://localhost:${PORT}`);
  console.log('Available endpoints:');
  console.log(`  GET  http://localhost:${PORT}/api/price/solana`);
  console.log(`  GET  http://localhost:${PORT}/api/price/xrpl`);
  console.log(`  GET  http://localhost:${PORT}/api/price/both`);
  console.log(`  POST http://localhost:${PORT}/api/scrape/custom`);
});
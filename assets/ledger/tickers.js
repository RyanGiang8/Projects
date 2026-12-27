/* what the board along the top runs through, in order. Kept on its own so the build can read it too */
const CA = [
  ['^GSPTSE', 'TSX'], ['^GSPC', 'S&P 500'], ['^IXIC', 'NASDAQ'], ['^DJI', 'DOW'],
  ['NVDA'], ['AAPL'], ['MSFT'], ['SHOP.TO', 'SHOP'], ['GOOGL'], ['AMZN'], ['RY.TO', 'RY'], ['META'], ['AVGO'], ['TSLA'], ['TD.TO', 'TD'], ['BRK-B', 'BRK.B'], ['JPM'], ['ENB.TO', 'ENB'], ['LLY'], ['V'], ['WMT'], ['BN.TO', 'BN'], ['MA'], ['XOM'], ['COST'], ['CNR.TO', 'CNR'], ['NFLX'], ['ORCL'], ['BMO.TO', 'BMO'], ['CNQ.TO', 'CNQ'], ['BNS.TO', 'BNS'],
  ['USDCAD=X', 'USD/CAD'], ['BTC-CAD', 'BTC']
];
const US = [
  ['^GSPC', 'S&P 500'], ['^IXIC', 'NASDAQ'], ['^DJI', 'DOW'], ['^RUT', 'RUSSELL'],
  ['NVDA'], ['AAPL'], ['MSFT'], ['GOOGL'], ['AMZN'], ['META'], ['AVGO'], ['TSLA'], ['BRK-B', 'BRK.B'], ['JPM'], ['LLY'], ['V'], ['WMT'], ['MA'], ['XOM'], ['COST'], ['NFLX'], ['ORCL'], ['JNJ'], ['HD'], ['PG'], ['BAC'], ['KO'], ['DIS'], ['AMD'], ['CVX'],
  ['USDCAD=X', 'USD/CAD'], ['BTC-USD', 'BTC']
];
export const boardFor = region => region === 'us' ? US : CA;

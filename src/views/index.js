'use strict';
const views = {
  home: require('./marketing').home,
  pricing: require('./pages').pricing,
  faq: require('./pages').faq,
  privacy: require('./pages').privacy,
  terms: require('./pages').terms,
  support: require('./pages').support,
  login: require('./app').login,
  forgot: require('./app').forgot,
  resetPassword: require('./app').resetPassword,
  authCallback: require('./app').authCallback,
  upload: require('./app').upload,
  payment: require('./app').payment,
  paymentResult: require('./app').paymentResult,
  orderStatus: require('./app').orderStatus,
  account: require('./app').account,
  reportPage: require('./report').reportPage,
  adminPage: require('./admin').adminPage,
};

module.exports = views;

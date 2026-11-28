// Only ever forward to our own app or UPI — never to arbitrary URLs.
function qp(k){return new URLSearchParams(location.search).get(k)||''}
function safeDeep(u){return /^(fairpay:\/\/|upi:\/\/pay\?)/i.test(u)?u:''}
function txt(id,v){var e=document.getElementById(id);if(e)e.textContent=v}
var PLAY='https://play.google.com/store/apps/details?id=com.fairpay.app';

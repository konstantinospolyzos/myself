/**
 * MYSELF - Google Drive storage
 *
 * Keeps your MYSELF log in one JSON file in your Google Drive:
 *   My Drive > MYSELF > MYSELF-data.json
 *
 * Set up once:
 *  1. In the MYSELF app open Settings and tap "Copy script". This copies this file
 *     with your own passphrase already filled in below.
 *  2. Go to https://script.google.com, tap "New project", name it MYSELF,
 *     replace everything in the editor with what you copied, and save.
 *  3. Deploy > New deployment > Select type: Web app.
 *     Execute as: Me. Who has access: Anyone. Tap Deploy and allow access.
 *     (Google says the app is not verified because it is your own script:
 *      tap Advanced > Go to MYSELF.)
 *  4. Copy the Web app URL (it ends in /exec) into MYSELF > Settings and tap Connect.
 *
 * Only someone with both the URL and the passphrase can read or change the file.
 */

const PASSPHRASE = 'CHANGE-ME';

const FOLDER_NAME = 'MYSELF';
const FILE_NAME = 'MYSELF-data.json';
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

function doPost(e) {
  var request;
  try {
    request = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return reply_({ ok: false, error: 'bad-request' });
  }
  if (PASSPHRASE === 'CHANGE-ME' || !PASSPHRASE) return reply_({ ok: false, error: 'set-passphrase' });
  if (!request || request.key !== PASSPHRASE) return reply_({ ok: false, error: 'wrong-passphrase' });

  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var file = getDataFile_();
    var data = readData_(file);
    var incoming = (request.days && typeof request.days === 'object') ? request.days : {};
    var changed = 0;
    Object.keys(incoming).forEach(function (key) {
      var day = incoming[key];
      if (!DAY_KEY.test(key) || !day || typeof day !== 'object') return;
      var current = data.days[key];
      // Newest change wins, day by day.
      if (!current || String(day.updated || '') > String(current.updated || '')) {
        data.days[key] = day;
        changed++;
      }
    });
    if (changed) {
      data.updated = new Date().toISOString();
      file.setContent(JSON.stringify(data, null, 1));
    }
    return reply_({
      ok: true,
      changed: changed,
      days: data.days,
      file: { name: FILE_NAME, url: file.getUrl() }
    });
  } finally {
    lock.releaseLock();
  }
}

// Opening the Web app URL in a browser shows this. It never returns your data.
function doGet() {
  return reply_({ ok: true, app: 'MYSELF', message: 'MYSELF storage is running. Use the MYSELF app to log your day.' });
}

// Optional: run this once from the editor to create the file and see where it is.
function setup() {
  var file = getDataFile_();
  Logger.log('Your MYSELF data file: ' + file.getUrl());
}

function getDataFile_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('FILE_ID');
  if (id) {
    try {
      var saved = DriveApp.getFileById(id);
      if (!saved.isTrashed()) return saved;
    } catch (err) {
      // The file was deleted: find or create it again below.
    }
  }
  var folders = DriveApp.getFoldersByName(FOLDER_NAME);
  var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(FOLDER_NAME);
  var files = folder.getFilesByName(FILE_NAME);
  var file = files.hasNext()
    ? files.next()
    : folder.createFile(FILE_NAME, JSON.stringify(emptyData_(), null, 1), 'application/json');
  props.setProperty('FILE_ID', file.getId());
  return file;
}

function readData_(file) {
  var text = file.getBlob().getDataAsString();
  try {
    var data = JSON.parse(text || '{}');
    if (!data || typeof data !== 'object') data = emptyData_();
    if (!data.days || typeof data.days !== 'object') data.days = {};
    data.app = 'MYSELF';
    data.version = 1;
    return data;
  } catch (err) {
    // Never overwrite a file we cannot read: keep a copy first.
    file.makeCopy('MYSELF-data backup ' + new Date().toISOString() + '.json');
    return emptyData_();
  }
}

function emptyData_() {
  return { app: 'MYSELF', version: 1, updated: new Date().toISOString(), days: {} };
}

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

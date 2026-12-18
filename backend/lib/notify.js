function notify(db, userId, title, body, link) {
  try {
    db.run(
      'INSERT INTO notifications (user_id, title, body, link) VALUES (?, ?, ?, ?)',
      [userId, title, body || null, link || null]
    );
  } catch (err) {
    // Notifications must never break a core action.
    console.error('Failed to create notification:', err.message);
  }
}

function notifyMany(db, userIds, title, body, link) {
  (userIds || []).forEach(id => notify(db, id, title, body, link));
}

module.exports = { notify, notifyMany };

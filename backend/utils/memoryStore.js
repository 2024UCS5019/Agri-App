// Shared in-memory user store when MongoDB Atlas is unavailable
const inMemoryUsers = new Map();

module.exports = {
  inMemoryUsers,
};

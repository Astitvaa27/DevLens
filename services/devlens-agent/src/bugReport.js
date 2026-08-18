function createBugReport({
  errorMessage = '',
  userExplanation = '',
  file = null,
  line = null,
  code = null,
  context = [],
}) {
  return {
    id: `bug-${Date.now()}`,

    error: {
      message: errorMessage,
    },

    userReport: {
      explanation: userExplanation,
    },

    location: {
      file,
      line,
    },

    evidence: {
      code,
      context,
    },

    status: 'detected',
  }
}

module.exports = {
  createBugReport,
}
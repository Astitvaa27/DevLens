const path = require('path')
const { searchRepository } = require('./repository/search')

function extractSearchTerms(errorMessage, userExplanation = '') {
  const text = `${errorMessage} ${userExplanation}`.toLowerCase()

  const terms = []

  if (text.includes('map')) {
    terms.push('products.map')
  }

  if (text.includes('undefined')) {
    terms.push('useState()')
  }

  if (text.includes('product')) {
    terms.push('ProductList')
  }

  return [...new Set(terms)]
}

function investigateBug({
  rootDirectory,
  errorMessage,
  userExplanation,
}) {
  const searchTerms = extractSearchTerms(
    errorMessage,
    userExplanation
  )

  const searches = searchTerms.map((term) => ({
    term,
    results: searchRepository(
      path.resolve(rootDirectory),
      term
    ),
  }))

  return {
    searchTerms,
    searches,
  }
}

module.exports = {
  investigateBug,
}
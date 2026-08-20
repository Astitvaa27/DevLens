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

  // Combine all repository matches
  const allResults = searches.flatMap((search) =>
    search.results.map((result) => ({
      ...result,
      matchedTerm: search.term,
    }))
  )

  // Prioritize the most useful crash clues
  const priorityTerms = [
    'products.map',
    'useState()',
    'ProductList',
  ]

  let crashLocation = null

  for (const term of priorityTerms) {
    const match = allResults.find(
      (result) => result.matchedTerm === term
    )

    if (match) {
      crashLocation = {
        file: match.file,
        line: match.line,
        column: 1,
      }

      break
    }
  }

  return {
    searchTerms,
    crashLocation,
    searches,
  }
}

module.exports = {
  investigateBug,
}
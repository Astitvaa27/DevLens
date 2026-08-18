import { useState } from 'react'
import './App.css'
import ProductList from './components/ProductList'

function App() {
  const [loggedIn, setLoggedIn] = useState(false)

  const handleLogin = (event) => {
    event.preventDefault()
    setLoggedIn(true)
  }

  if (!loggedIn) {
    return (
      <div className="app">
        <main className="login-page">
          <div className="login-card">
            <div className="logo">DS</div>

            <h1>DevStore</h1>

            <p className="subtitle">
              Sign in to continue shopping
            </p>

            <form onSubmit={handleLogin}>
              <label>
                Email
                <input
                  type="email"
                  placeholder="demo@example.com"
                  defaultValue="demo@example.com"
                  required
                />
              </label>

              <label>
                Password
                <input
                  type="password"
                  placeholder="Password"
                  defaultValue="password"
                  required
                />
              </label>

              <button type="submit" className="login-button">
                Login
              </button>
            </form>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>DevStore</h1>
          <span>Demo Application</span>
        </div>

        <button
          className="logout-button"
          onClick={() => setLoggedIn(false)}
        >
          Logout
        </button>
      </header>

      <main className="content">
        <div className="page-heading">
          <div>
            <p className="eyebrow">WELCOME BACK</p>
            <h2>Products</h2>
          </div>

          <div className="cart">
            🛒 Cart
          </div>
        </div>

        <ProductList />
      </main>
    </div>
  )
}

export default App
import { useState } from 'react'
import './App.css'

function App() {
  const [products] = useState()

  return (
    <div className="app">
      <header className="header">
        <h1>DevStore</h1>
        <span>Demo Application</span>
      </header>

      <main className="content">
        <h2>Products</h2>

        <div className="products">
          {products.map((product) => (
            <div className="product-card" key={product.id}>
              <h3>{product.name}</h3>
              <p>₹{product.price}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  )
}

export default App
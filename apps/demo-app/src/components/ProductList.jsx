import { useState } from 'react'

function ProductList() {
  // ⚠️ INTENTIONAL BUG #1
  // This should eventually be initialized as [].
  const [products] = useState()

  return (
    <div className="products">
      {products.map((product) => (
        <div className="product-card" key={product.id}>
          <h3>{product.name}</h3>
          <p>₹{product.price}</p>
        </div>
      ))}
    </div>
  )
}

export default ProductList
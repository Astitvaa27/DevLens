import { useState } from 'react'

function ProductList() {
  const [products] = useState([])

  return (
    <div>
      {products.map((product) => (
        <div key={product.id}>
          {product.name}
        </div>
      ))}
    </div>
  )
}

export default ProductList
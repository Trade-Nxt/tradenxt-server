import type { Request, Response, NextFunction } from 'express'
import type { CatalogueResponse } from '../../shared/api-contracts.js'
import { fetchProducts, fetchCategories } from '../services/tradenxtClient.js'

/**
 * GET /catalogue
 *
 * Proxies tradenxt-server's product + category endpoints and returns
 * the shape our frontend expects. Priceless — even though tradenxt-
 * server might expose prices to authenticated customers on its own
 * routes, we strip nothing because the type has no price field to
 * begin with. If tradenxt-server ever adds price into the Product
 * shape, we filter it here.
 *
 * Aggressive edge cache — the catalogue rebuilds nightly on the
 * tradenxt-server side, so 5–15 min at the edge is safe.
 */
export async function getCatalogue(_req: Request, res: Response, next: NextFunction) {
  try {
    const [products, categories] = await Promise.all([
      fetchProducts(),
      fetchCategories(),
    ])

    const body: CatalogueResponse = {
      products,
      categories,
      version: new Date().toISOString(),
    }

    res
      .set('Cache-Control', 'public, max-age=300, stale-while-revalidate=3600')
      .json(body)
  } catch (err) {
    next(err)
  }
}

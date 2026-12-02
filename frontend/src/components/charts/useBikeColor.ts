import { useCallback, useMemo } from 'react'
import { useBikes } from '../../api/queries'
import { bikeColor, type BikeColorOf } from './bikeColor'

// bikeColor over the user's bikes (the cached ['bikes'] list every page
// already loads): (bikeId) => its stable chart colour.
export function useBikeColor(): BikeColorOf {
  const { data: bikes } = useBikes()
  const ids = useMemo(() => bikes?.map((bike) => bike.id), [bikes])
  return useCallback((bikeId: number) => bikeColor(bikeId, ids), [ids])
}

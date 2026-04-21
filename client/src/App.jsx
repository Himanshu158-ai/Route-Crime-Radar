import React, { useEffect, useState, useRef } from 'react'
import { Marker, Popup, Polyline } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { MapContainer } from 'react-leaflet/MapContainer'
import { TileLayer } from 'react-leaflet/TileLayer'
import { useMap } from 'react-leaflet/hooks'
import L from 'leaflet'
import axios from 'axios'

// Fix leaflet default marker icon
delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
})

// ─── Custom Icons ─────────────────────────────────────────────────────────────
const userIcon = L.divIcon({
  html: `<div style="width:18px;height:18px;background:#2563eb;border:3px solid white;border-radius:50%;box-shadow:0 0 0 4px rgba(37,99,235,0.25)"></div>`,
  iconSize: [18, 18], iconAnchor: [9, 9], className: ''
})

const destIcon = L.divIcon({
  html: `<div style="width:18px;height:18px;background:#16a34a;border:3px solid white;border-radius:50%;box-shadow:0 0 0 4px rgba(22,163,74,0.25)"></div>`,
  iconSize: [18, 18], iconAnchor: [9, 9], className: ''
})

// ─── Live Location Component ──────────────────────────────────────────────────
function LiveLocationMarker({ onLocationFound }) {
  const [position, setPosition] = useState(null)
  const map = useMap()
  const firstTime = useRef(true)

  useEffect(() => {
    map.locate({ watch: true, enableHighAccuracy: true })

    map.on('locationfound', (e) => {
      setPosition(e.latlng)
      onLocationFound(e.latlng)
      if (firstTime.current) {
        map.flyTo(e.latlng, 15)
        firstTime.current = false
      }
    })

    map.on('locationerror', (e) => {
      console.error('Location error:', e.message)
    })

    return () => map.stopLocate()
  }, [map])

  return position ? (
    <Marker position={position} icon={userIcon}>
      <Popup>
        <div style={{ fontFamily: 'sans-serif', fontSize: '13px' }}>
          <strong>📍your are here</strong><br />
          <span style={{ color: '#666' }}>{position.lat.toFixed(5)}, {position.lng.toFixed(5)}</span>
        </div>
      </Popup>
    </Marker>
  ) : null
}

// ─── Route + Destination Component ───────────────────────────────────────────
function RouteLayer({ destination }) {
  const map = useMap()

  useEffect(() => {
    if (destination) {
      map.flyTo([destination.lat, destination.lng], 14)
    }
  }, [destination])

  return destination ? (
    <Marker position={[destination.lat, destination.lng]} icon={destIcon}>
      <Popup>
        <div style={{ fontFamily: 'sans-serif', fontSize: '13px' }}>
          <strong>🏁 Destination</strong><br />
          <span style={{ color: '#666' }}>{destination.name}</span>
        </div>
      </Popup>
    </Marker>
  ) : null
}

// ─── Main App ─────────────────────────────────────────────────────────────────
const App = () => {
  const [userLocation, setUserLocation] = useState(null)
  const [destination, setDestination] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [suggestions, setSuggestions] = useState([])
  const [loading, setLoading] = useState(false)
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [error, setError] = useState('')
  const debounceRef = useRef(null)
  const [routeCoords, setRouteCoords] = useState([])
  const [distance, setDistance] = useState('')
  const [time, setTime] = useState('')
  const [checkpoints, setCheckpoints] = useState([])
  const [route, setRoute] = useState(false)

  // Nominatim search with debounce
  const handleSearchInput = (val) => {
    setSuggestions([])
    setSearchQuery(val)
    setError('')
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (!val.trim()) { setSuggestions([]); return }

    debounceRef.current = setTimeout(async () => {
      setLoading(true)
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(val)}&format=json&limit=5&countrycodes=in`,
          { headers: { 'Accept-Language': 'en' } }
        )
        const data = await res.json()
        setSuggestions(data)
      } catch {
        setError('Search failed, Check your internet connection')
      } finally {
        setLoading(false)
      }
    }, 800)
  }

  const selectDestination = (place) => {
    setDestination({
      lat: parseFloat(place.lat),
      lng: parseFloat(place.lon),
      name: place.display_name.split(',').slice(0, 3).join(', ')
    })
    setSearchQuery(place.display_name.split(',').slice(0, 2).join(', '))
    setSuggestions([])
    setMobileDrawerOpen(false)

  }

  const clearDestination = () => {
    setDestination(null)
    setSearchQuery('')
    setSuggestions([])
    setRoute(false)
    setRouteCoords([])
    setDistance('')
    setTime('')
    setCheckpoints([])  
  }

  // get area name
  async function getAreaName(lat, lng) {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`
      )
      const data = await res.json()

      const address = data?.address || {}

      // Priority order me nikalo
      const localarea = address.village
        || address.suburb
        || address.neighbourhood
        || address.city_district
        || address.town
        || address.city
        || address.county
        || address.state_district
        || "Unknown Area"

      const state = address.state || "Unknown State"
      console.log(address);

      return { localarea, state }
    } catch (error) {
      console.error("Error fetching area:", error)
      return { localarea: "Unknown Area", state: "Unknown State" }
    }
  }

  // get checkpoints
  async function getCheckpoints(allCoords, distanceKm) {
    const count = Math.min(Math.round(distanceKm / 10), 4);

    const checkpoints = []

    for (let i = 1; i <= count; i++) {
      const index = Math.floor((i / (count + 1)) * allCoords.length)
      const [lat, lng] = allCoords[index]
      // checkpoints.push({ lat, lng })
      const area = await getAreaName(lat, lng)
      // console.log(area.localarea,area.state);
      checkpoints.push({ lat, lng, localarea: area.localarea, state: area.state })
    }

    return checkpoints
  }

  // creat rout to destination
  async function fetchRoute() {
    setRoute(true)
    const url = `https://router.project-osrm.org/route/v1/driving/${userLocation.lng},${userLocation.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson`

    const res = await fetch(url)
    const data = await res.json()

    const coords = data.routes[0].geometry.coordinates.map(
      ([lng, lat]) => [lat, lng]
    )

    const km = (data.routes[0].distance / 1000).toFixed(1)
    const secs = data.routes[0].duration
    const hrs = Math.floor(secs / 3600)
    const mins = Math.floor((secs % 3600) / 60)
    const time = hrs > 0 ? `${hrs}h ${mins}m` : `${mins} min`

    setDistance(km + ' km')
    setTime(time)

    setRouteCoords(coords)
    setMobileDrawerOpen(false)

    const points = await getCheckpoints(coords, km)
    setCheckpoints(points);
    // console.log(points);

    const uniqueData = points.filter(
      (point, index, self) =>
        index === self.findIndex((p) => p.localarea === point.localarea)
    );
    // console.log(uniqueData);

    try {
      await axios.post('http://localhost:3000/api/crime', {
        checkpoints: uniqueData,
      })
    } catch (error) {
      console.log(error)
    }
  }

  // ── Search Panel (shared between desktop sidebar + mobile drawer) ──────────
  const renderSearchPanel = () => (
    <div className="p-5 h-full flex flex-col gap-4">

      {/* Header */}
      <div>
        <div className="flex items-center gap-2 mb-1">
          <div className="w-2 h-2 bg-red-500 rounded-full"></div>
          <span className="text-[11px] font-semibold text-red-500 tracking-[1px] uppercase">Safe Route</span>
        </div>
        <h1 className="text-[20px] font-bold text-slate-900 m-0 leading-tight">Find your safe path</h1>
        <p className="text-xs text-slate-400 mt-1 mb-0">Crime spots will appear on route</p>
      </div>

      {/* Your Location */}
      <div className="bg-green-50 border border-green-200 rounded-[10px] p-3">
        <div className="text-[11px] text-green-600 font-semibold mb-1">YOUR LOCATION</div>
        <div className="text-[13px] text-green-800">
          {userLocation
            ? `${userLocation.lat.toFixed(4)}, ${userLocation.lng.toFixed(4)}`
            : '📡 Getting location...'}
        </div>
      </div>

      {/* Destination Search */}
      <div className="relative flex-1">
        <div className="text-[11px] text-slate-500 font-semibold mb-2">DESTINATION</div>

        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={e => handleSearchInput(e.target.value)}
            placeholder="City, area or landmark..."
            className="w-full py-[11px] pr-10 pl-[14px] border-[1.5px] border-slate-200 rounded-[10px] text-[14px] outline-none box-border bg-white text-slate-900 transition-colors focus:border-blue-600 placeholder-slate-300"
          />
          {searchQuery && (
            <button
              onClick={clearDestination}
              className="absolute right-[10px] top-1/2 -translate-y-1/2 bg-transparent border-none cursor-pointer text-[16px] text-slate-400"
            >×</button>
          )}

          {/* Suggestions */}
          {suggestions.length > 0 && (
            <div className="absolute top-full h-[15rem] left-0 right-0 z-[9999] bg-white border border-slate-200 rounded-[10px] shadow-[0_8px_24px_rgba(0,0,0,0.1)] overflow-y-auto mt-1 max-h-60 flex flex-col">
              {suggestions.map((place, i) => (
                <div
                  key={i}
                  onClick={() => selectDestination(place)}
                  className={`px-[14px] py-[11px] cursor-pointer text-[13px] text-slate-900 transition-colors hover:bg-slate-50 ${i < suggestions.length - 1 ? 'border-b border-slate-100' : ''}`}
                >
                  <div className="font-medium">{place.display_name.split(',')[0]}</div>
                  <div className="text-[11px] text-slate-400 mt-[2px]">
                    {place.display_name.split(',').slice(1, 3).join(',')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Loading */}
        {loading && (
          <div className="text-xs text-slate-400 py-2 px-1">Searching...</div>
        )}

        {/* Error */}
        {error && (
          <div className="text-xs text-red-500 py-2 px-1">{error}</div>
        )}
      </div>

      {/* Destination set info */}
      {destination && (
        <div className="bg-blue-50 border border-blue-200 rounded-[10px] p-3">
          <div className="text-[11px] text-blue-600 font-semibold mb-1">DESTINATION SET</div>
          <div className="text-[13px] text-blue-800 font-medium">{destination.name}</div>
          <div className="text-[11px] text-black font-semibold mt-[2px]">
            {/* {destination.lat.toFixed(4)}, {destination.lng.toFixed(4)} */}
            {time && distance && `time: ${time}, distance: ${distance}`}
          </div>
        </div>
      )}

      {/* Find Route Button */}
      <button
        onClick={fetchRoute}
        disabled={!userLocation || !destination}
        className={`w-full p-[13px] border-none rounded-[10px] text-[14px] font-semibold transition-all tracking-[0.3px] ${route ? 'hidden' : ''} ${userLocation && destination
          ? 'bg-slate-900 text-white cursor-pointer'
          : 'bg-slate-200 text-slate-400 cursor-not-allowed'
          }`}
      >
        {!userLocation ? '📡 Location mil rahi hai...' : !destination ? 'Destination select karo' : '🔍 Your Safe Route'}
      </button>

      {/* Legend */}
      <div className="flex gap-4 pt-1">
        <div className="flex items-center gap-[6px]">
          <div className="w-[10px] h-[10px] bg-blue-600 rounded-full"></div>
          <span className="text-[11px] text-slate-500">You</span>
        </div>
        <div className="flex items-center gap-[6px]">
          <div className="w-[10px] h-[10px] bg-green-600 rounded-full"></div>
          <span className="text-[11px] text-slate-500">Destination</span>
        </div>
        <div className="flex items-center gap-[6px]">
          <div className="w-[10px] h-[10px] bg-red-500 rounded-full"></div>
          <span className="text-[11px] text-slate-500">Crime spot</span>
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex h-screen w-screen overflow-hidden font-sans">

      {/* ── DESKTOP SIDEBAR ── */}
      <div className="hidden md:flex w-[340px] shrink-0 bg-white border-r border-slate-200 z-[100] flex-col overflow-y-auto">
        {renderSearchPanel()}
      </div>

      {/* ── MAP ── */}
      <div className="flex-1 relative">

        {/* Mobile Top Bar */}
        <div className="absolute top-0 left-0 right-0 z-[500] bg-white border-b border-slate-200 py-3 px-4 flex items-center justify-between md:hidden">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 bg-red-500 rounded-full"></div>
            <span className="text-[15px] font-bold text-slate-900">Safe Route</span>
          </div>
          <button
            onClick={() => setMobileDrawerOpen(true)}
            className="bg-slate-900 text-white border-none rounded-lg py-2 px-[14px] text-[13px] font-semibold cursor-pointer flex items-center gap-[6px]"
          >
            <span>☰</span> Search
          </button>
        </div>

        {/* Map Container */}
        <MapContainer
          center={[28.6129, 77.2090]}
          zoom={13}
          scrollWheelZoom={true}
          style={{ height: '100%', width: '100%' }}
          zoomControl={false}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <LiveLocationMarker onLocationFound={setUserLocation} />
          <RouteLayer destination={destination} />
          {routeCoords.length > 0 && (
            <Polyline positions={routeCoords} color="#2d59e9ff" weight={5} />
          )}
        </MapContainer>
      </div>

      {/* ── MOBILE DRAWER (slides from bottom) ── */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-[1000] bg-black/40 flex flex-col justify-end md:hidden"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="bg-white rounded-t-[20px] max-h-[85vh] overflow-y-auto w-full h-[70%] animate-slideUp"
            onClick={e => e.stopPropagation()}
          >
            {/* Drawer Handle */}
            <div className="flex justify-between items-center pt-[14px] px-5 border-b border-slate-100">
              <span className="text-[15px] font-bold text-slate-900">Search Destination</span>
              <button
                onClick={() => setMobileDrawerOpen(false)}
                className="bg-transparent border-none text-[24px] cursor-pointer text-slate-500 pb-2 leading-[1]"
              >×</button>
            </div>
            {renderSearchPanel()}
          </div>
        </div>
      )}

      {/* CSS for animation and leaflet overrides */}
      <style>{`
        @keyframes slideUp {
          from { transform: translateY(100%); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }
        .animate-slideUp {
          animation: slideUp 0.3s ease-out;
        }

        .leaflet-control-zoom {
          margin-bottom: 20px !important;
          margin-right: 10px !important;
        }
      `}</style>
    </div>
  )
}

export default App
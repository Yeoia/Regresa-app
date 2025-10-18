import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET(request: NextRequest) {
  try {
    // Contar mascotas perdidas activas
    const totalLost = await db.lostPet.count({
      where: {
        status: 'active'
      }
    })
    
    // Contar mascotas encontradas (resueltas)
    const totalFound = await db.lostPet.count({
      where: {
        status: 'found'
      }
    })
    
    // Contar casos activos (perdidas + avistamientos recientes)
    const recentSightings = await db.sighting.count({
      where: {
        sightingDate: {
          gte: new Date(new Date().getTime() - 7 * 24 * 60 * 60 * 1000) // Últimos 7 días
        }
      }
    })
    
    const activeCases = totalLost + recentSightings
    
    // Estadísticas adicionales
    const lostByType = await db.lostPet.groupBy({
      by: ['petType'],
      where: {
        status: 'active'
      },
      _count: {
        petType: true
      }
    })
    
    const sightingsByType = await db.sighting.groupBy({
      by: ['animalType'],
      where: {
        sightingDate: {
          gte: new Date(new Date().getTime() - 30 * 24 * 60 * 60 * 1000) // Últimos 30 días
        }
      },
      _count: {
        animalType: true
      }
    })
    
    // Coincidencias pendientes
    const pendingMatches = await db.match.count({
      where: {
        status: 'pending'
      }
    })
    
    // Coincidencias confirmadas
    const confirmedMatches = await db.match.count({
      where: {
        status: 'confirmed'
      }
    })
    
    return NextResponse.json({
      totalLost,
      totalFound,
      activeCases,
      pendingMatches,
      confirmedMatches,
      lostByType,
      sightingsByType
    })
  } catch (error) {
    console.error('Error fetching stats:', error)
    return NextResponse.json(
      { error: 'Error fetching statistics' },
      { status: 500 }
    )
  }
}
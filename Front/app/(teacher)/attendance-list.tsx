import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, ActivityIndicator, Platform, Dimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import ProtectedRoute from '@/components/ProtectedRoute';
import { AntDesign } from '@expo/vector-icons';
import * as XLSX from 'xlsx';
import { API_URL } from '@/services/api';
import { SectionAttendanceRow } from '@/types/domain';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const isWeb = Platform.OS === 'web';

function AttendanceListContent() {
  const router = useRouter();
  const { courseId } = useLocalSearchParams();
  const [students, setStudents] = useState<SectionAttendanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dates, setDates] = useState<string[]>([]);
  const [editMode, setEditMode] = useState(false);
  const [editedAttendance, setEditedAttendance] = useState<SectionAttendanceRow[] | null>(null);
  const [hoveredStudent, setHoveredStudent] = useState<string | null>(null);
  const [modifiedAttendance, setModifiedAttendance] = useState<{ [key: string]: SectionAttendanceRow['asistencia'] }>({});

  useEffect(() => {
    const fetchAttendanceData = async () => {
      try {
        setLoading(true);
        const response = await fetch(`${API_URL}/api/db/attendance/report?seccion_id=${courseId}`);
        if (!response.ok) {
          throw new Error('Error al cargar los datos de asistencia');
        }
        const data: any[] = await response.json();
        // Mapea los datos para incluir estudiante_id
        const mappedData: SectionAttendanceRow[] = data.map((student: any) => ({
          estudiante: student.estudiante,
          estudiante_id: student.estudiante_id, 
          asistencia: student.asistencia,
        }));
        setStudents(mappedData);

        // Extraer todas las fechas únicas de las asistencias
        const uniqueDates = new Set<string>();
        mappedData.forEach(student => {
          Object.keys(student.asistencia).forEach(date => uniqueDates.add(date));
        });
        setDates(Array.from(uniqueDates).sort());
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error desconocido');
      } finally {
        setLoading(false);
      }
    };

    fetchAttendanceData();
  }, [courseId]);

  // Función para calcular el porcentaje de asistencia de un estudiante
  const calcularPorcentajeEstudiante = (student: SectionAttendanceRow) => {
    const total = dates.length;
    const presentes = dates.filter(date => student.asistencia[date]?.estado === '🟢').length;
    return total === 0 ? 0 : Math.round((presentes / total) * 100);
  };

  // Función para calcular el porcentaje general de asistencia
  const calcularPorcentajeAsistencia = () => {
    let total = 0;
    let presentes = 0;
    students.forEach((student) => {
      dates.forEach((date) => {
        total++;
        if (student.asistencia[date]?.estado === '🟢') {
          presentes++;
        }
      });
    });
    if (total === 0) return 0;
    return Math.round((presentes / total) * 100);
  };

  const porcentajeAsistencia = calcularPorcentajeAsistencia();
  const porcentajeMinimo = 70;

  // Función para manejar el click en un punto de asistencia
  const handleToggleAttendance = (studentIdx: number, date: string) => {
    if (!editMode || !editedAttendance) return;
    setEditedAttendance(prev => {
      if (!prev) return prev;
      const newData = [...prev];
      const student = { ...newData[studentIdx] };
      const asistencia = { ...student.asistencia };
      asistencia[date] = {
        ...asistencia[date],
        estado: asistencia[date]?.estado && asistencia[date]?.estado !== '❌' && asistencia[date]?.estado !== '🔴' ? '🔴' : '🟢'
      };
      student.asistencia = asistencia;
      newData[studentIdx] = student;
      return newData;
    });
  };

  const handleEdit = async () => {
    try {
      // Primero eliminamos los registros manuales
      const response = await fetch(`${API_URL}/api/db/attendance/manual/delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ seccion_id: Number(courseId) }),
      });

      if (!response.ok) {
        throw new Error('Error al eliminar registros manuales');
      }

      // Si la eliminación fue exitosa, procedemos con la edición
      setEditedAttendance(JSON.parse(JSON.stringify(students)));
      setEditMode(true);
    } catch (error) {
      console.error('Error al iniciar edición:', error);
      // Aquí podrías agregar un mensaje de error para el usuario
    }
  };

  const handleCancel = () => {
    setEditMode(false);
    setEditedAttendance(null);
  };

  const handleSave = async () => {
    try {
      if (editedAttendance) {
        for (const student of editedAttendance) {
          for (const date in student.asistencia) {
            const asistenciaData = student.asistencia[date];
            const isPresent = asistenciaData.estado === '🟢';

            if (isPresent) {
              const requestData = {
                alumno_id: Number(asistenciaData.alumno_id),
                seccion_id: Number(courseId),
                modulo_id: Number(asistenciaData.modulo_id)
              };

              const response = await fetch(`${API_URL}/api/db/attendance/manual`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(requestData),
              });

              if (!response.ok) {
                const errorData = await response.text();
                throw new Error(`Error al guardar asistencia: ${errorData}`);
              }
            }
          }
        }
        setStudents(editedAttendance);
      }
      setEditMode(false);
      setEditedAttendance(null);
    } catch (error) {
      console.error('Error al guardar cambios:', error);
      // Aquí podrías agregar un mensaje de error para el usuario
    }
  };

  const descargarExcel = async () => {
    try {
      // Crear el array de datos para el Excel
      const data = [];
      
      // Agregar los encabezados
      const headers = ['Estudiante', 'Porcentaje Asistencia', ...dates];
      data.push(headers);

      // Agregar los datos de cada estudiante
      students.forEach((student, index) => {
        // Crear la fórmula para calcular el porcentaje
        // La fórmula contará los "🟢" y dividirá por el total de fechas
        const startCol = 3; // Columna C (primera fecha)
        const endCol = 2 + dates.length; // Última columna de fechas
        const row = index + 2; // +2 porque la primera fila es el encabezado y Excel es 1-based
        
        const formula = `=ROUND(COUNTIF(C${row}:${String.fromCharCode(64 + endCol)}${row},"🟢")/${dates.length}*100,0)`;

        const rowData = [
          student.estudiante,
          { t: 'f', f: formula }, // Fórmula de Excel
          ...dates.map(date => student.asistencia[date]?.estado || '❌')
        ];
        data.push(rowData);
      });

      // Crear el libro de Excel
      const ws = XLSX.utils.aoa_to_sheet(data);
      
      // Ajustar el ancho de las columnas
      const colWidths = [
        { wch: 30 }, // Columna de nombres
        { wch: 20 }, // Columna de porcentaje
        ...dates.map(() => ({ wch: 15 })) // Columnas de fechas
      ];
      ws['!cols'] = colWidths;

      // Crear el libro
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Asistencia");

      // Generar el archivo
      const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      
      // Convertir a Blob
      const blob = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      
      // Crear el enlace de descarga
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      
      // Configurar el enlace
      link.setAttribute('href', url);
      link.setAttribute('download', `asistencia_${courseId}_${new Date().toISOString().split('T')[0]}.xlsx`);
      link.style.visibility = 'hidden';
      
      // Agregar el enlace al documento y simular el clic
      document.body.appendChild(link);
      link.click();
      
      // Limpiar
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Error al descargar el archivo:', error);
      alert('Error al descargar el archivo');
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#8B0000" />
        <Text style={styles.loadingText}>Cargando datos de asistencia...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => router.push('/courses')}>
          <Text style={styles.retryButtonText}>Volver a intentar</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
      <View style={{ flex: 1, backgroundColor: '#f5f5f5' }}>
        <View style={StylesHeader.header}>
          <TouchableOpacity onPress={() => router.push('/courses')} style={styles.backButton}>
            <Text style={styles.backButtonText}>{'< Volver'}</Text>
          </TouchableOpacity>
          <Image
            source={{ uri: 'https://www.udp.cl/cms/wp-content/uploads/2021/06/UDP_LogoRGB_2lineas_Blanco_SinFondo.png' }}
            style={styles.image}
            resizeMode="contain"
          />
          <Text style={StylesHeader.headerText}>Lista de Asistencia</Text>
        </View>

        <View style={styles.mainContentRow}>
          <View style={styles.cardsRow}>
            <View style={styles.infoCard}>
              <Text style={styles.cardTitle}>Asistencia General</Text>
              <Text style={styles.cardValue}>{porcentajeAsistencia}%</Text>
            </View>
            <View style={styles.infoCard}>
              <Text style={styles.cardTitle}>Mínimo para aprobar</Text>
              <Text style={styles.cardValue}>{porcentajeMinimo}%</Text>
            </View>
            <View style={styles.editButtonsContainer}>
              {!editMode ? (
                <TouchableOpacity style={styles.editButton} onPress={handleEdit}>
                  <Text style={styles.editButtonText}>Editar</Text>
                </TouchableOpacity>
              ) : (
                <>
                  <TouchableOpacity style={styles.saveButton} onPress={handleSave}>
                    <Text style={styles.saveButtonText}>Guardar</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </View>
        </View>

        <View style={styles.containerCentered}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tableScroll}>
            <View style={styles.tableCard}>
              <View style={styles.headerRowRounded}>
                <View style={[styles.cell, styles.nameCell]}>
                  <Text style={styles.headerText}>Estudiante</Text>
                </View>
                {dates.map((date) => (
                  <View key={date} style={styles.cell}>
                    <Text style={styles.headerText}>{date}</Text>
                  </View>
                ))}
              </View>

              <ScrollView>
                {(editMode ? (editedAttendance || []) : students).map((student, studentIdx) => (
                  <View
                    key={student.estudiante}
                    // En web cada View apila aparte (z-index: 0): sin subir la
                    // fila y su celda, las filas siguientes tapan el tooltip.
                    style={[styles.row, hoveredStudent === student.estudiante && styles.rowHovered]}
                  >
                    <View style={[styles.cell, styles.nameCell, hoveredStudent === student.estudiante && styles.rowHovered]}>
                      {Platform.OS === 'web' ? (
                        <div
                          onMouseEnter={() => setHoveredStudent(student.estudiante)}
                          onMouseLeave={() => setHoveredStudent(null)}
                          style={{ position: 'relative', width: '100%' }}
                        >
                          <Text style={styles.studentName}>{student.estudiante}</Text>
                          {hoveredStudent === student.estudiante && (
                            <View style={styles.tooltip}>
                              <Text style={styles.tooltipText}>
                                {(() => {
                                  const total = dates.length;
                                  const presentes = dates.filter(date => student.asistencia[date]?.estado === '🟢').length;
                                  return total === 0 ? '0%' : `${Math.round((presentes / total) * 100)}% asistencia`;
                                })()}
                              </Text>
                            </View>
                          )}
                        </div>
                      ) : (
                        <View style={{ position: 'relative', width: '100%' }}>
                          <Text style={styles.studentName}>{student.estudiante}</Text>
                        </View>
                      )}
                    </View>
                    {dates.map((date) => (
                      <View key={date} style={styles.cell}>
                        {editMode ? (
                          <TouchableOpacity onPress={() => handleToggleAttendance(studentIdx, date)}>
                            <View style={student.asistencia[date]?.estado && student.asistencia[date]?.estado !== '❌' && student.asistencia[date]?.estado !== '🔴' ? styles.dotGreen : styles.dotRed} />
                          </TouchableOpacity>
                        ) : (
                          student.asistencia[date]?.estado && student.asistencia[date]?.estado !== '❌' && student.asistencia[date]?.estado !== '🔴' ? (
                            <View style={styles.dotGreen} />
                          ) : (
                            <View style={styles.dotRed} />
                          )
                        )}
                      </View>
                    ))}
                  </View>
                ))}
              </ScrollView>
            </View>
          </ScrollView>
        </View>

        <View style={styles.addButtonContainer}>
          <TouchableOpacity 
            style={styles.addButton}
            onPress={descargarExcel}
          >
            <AntDesign name="download" size={56} color="#8B0000" />
          </TouchableOpacity>
        </View>
      </View>
  );
}

const StylesHeader = StyleSheet.create({
  header: {
    width: '100%',
    height: 70,
    backgroundColor: '#8B0000',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingTop: 0,
  },
  headerText: {
    color: '#fff',
    fontSize: 22,
    fontWeight: 'bold',
    flex: 1,
    textAlign: 'center',
  },
});

const styles = StyleSheet.create({
  // Sin este tope, el padre (alignItems: 'center') le da el ancho de la
  // tabla y queda cortada a ambos lados sin poder desplazarse.
  tableScroll: {
    maxWidth: '100%',
  },
  containerCentered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    padding: 6,
    marginTop: 0,
  },
  image: {
    width: 60,
    height: 60,
    marginRight: 12,
  },
  headerRowRounded: {
    flexDirection: 'row',
    backgroundColor: '#8B0000',
    paddingVertical: 6,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  row: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#ddd',
    paddingVertical: 6,
  },
  rowHovered: {
    zIndex: 10,
  },
  cell: {
    width: 60,
    padding: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  nameCell: {
    width: 120,
    alignItems: 'flex-start',
  },
  headerText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  studentName: {
    fontSize: 13,
  },
  dotGreen: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#4CAF50',
    borderWidth: 2,
    borderColor: '#388E3C',
  },
  dotRed: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#F44336',
    borderWidth: 2,
    borderColor: '#B71C1C',
  },
  backButton: {
    marginRight: 10,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 4,
    backgroundColor: '#fff',
    alignSelf: 'center',
    zIndex: 2,
  },
  backButtonText: {
    color: '#8B0000',
    fontWeight: 'bold',
    fontSize: 14,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
  },
  loadingText: {
    marginTop: 10,
    color: '#8B0000',
    fontSize: 16,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    padding: 20,
  },
  errorText: {
    color: '#8B0000',
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 20,
  },
  retryButton: {
    backgroundColor: '#8B0000',
    padding: 10,
    borderRadius: 8,
  },
  retryButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  cardsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 20,
    marginBottom: 10,
    backgroundColor: 'transparent',
  },
  infoCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    minWidth: 140,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  cardTitle: {
    color: '#8B0000',
    fontWeight: 'bold',
    fontSize: 15,
    marginBottom: 4,
  },
  cardValue: {
    color: '#8B0000',
    fontWeight: 'bold',
    fontSize: 22,
  },
  tableCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 8,
    marginTop: 8,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
    overflow: 'visible',
  },
  editButton: {
    backgroundColor: '#8B0000',
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderRadius: 8,
    marginLeft: 8,
  },
  editButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 15,
  },
  saveButton: {
    backgroundColor: '#4CAF50',
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderRadius: 8,
    marginLeft: 8,
  },
  saveButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 15,
  },
  cancelButton: {
    backgroundColor: '#F44336',
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderRadius: 8,
    marginLeft: 8,
  },
  cancelButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 15,
  },
  mainContentRow: {
    width: '100%',
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 8,
  },
  cardsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
  },
  editButtonsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 24,
    gap: 8,
  },
  tooltip: {
    position: 'absolute',
    left: 0,
    top: 28,
    backgroundColor: '#8B0000',
    opacity: 1,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 22,
    borderWidth: 3,
    borderColor: '#fff',
    zIndex: 9999,
    minWidth: 110,
    alignItems: 'center',
    boxShadow: '0 6px 24px rgba(0,0,0,0.18)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 8,
  },
  tooltipText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 15,
    textAlign: 'center',
  },
  addButtonContainer: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    alignItems: 'flex-end',
  },
  addButton: {
    backgroundColor: 'transparent',
    padding: 0,
  },
  buttonPressed: {
    backgroundColor: '#c4b9b9',
    transform: [{ scale: 1 }],
  },
});

// El guard envuelve la pantalla completa: así ni los efectos (carga de datos)
// ni los returns tempranos de carga/error corren sin sesión o con otro rol.
export default function AttendanceList() {
  return (
    <ProtectedRoute allowedRoles={['profesor', 'teacher']}>
      <AttendanceListContent />
    </ProtectedRoute>
  );
}

# Sensor & Camera Setup

## Camera

Use a stable camera position and even lighting. Keep the joints in frame throughout the movement. Use a side or rear camera view that matches the selected Gait mode. Check the landmark overlay before recording.

## Heart rate sensor

1. Use a device that advertises the Bluetooth GATT `heart_rate` service.
2. In Training, select the sensor in the browser's pairing dialog and confirm that BPM appears.
3. If using a Polar Verity Sense, follow the manufacturer's placement instructions and confirm that STRAPS receives BPM before starting. Device-specific placement and compatibility results are pending.

STRAPS reads 8-bit heart rate notifications through Web Bluetooth. Support for 16-bit HR, accelerometer, and gyroscope data is pending.
